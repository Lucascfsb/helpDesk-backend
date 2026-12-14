import { prisma } from "@/database/prisma";
import { AppError } from "@/utils/AppError";

const ONE_HOUR_MS = 60 * 60 * 1000;
const TIME_ZONE = "America/Sao_Paulo";

interface Request {
  title: string;
  description?: string;
  scheduledAt: Date;
  customerId: string;
  technicianId?: string;
  serviceIds: string[];
  userRole?: string;
}

function getSaoPauloHourSlot(date: Date): {
  slot: string;
  minutes: string;
} {
  const formatter = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";

  return {
    slot: `${hour}:${minute}`,
    minutes: minute,
  };
}

function hasOverlap(
  startA: Date,
  endA: Date,
  startB: Date,
  endB: Date,
): boolean {
  return startA.getTime() < endB.getTime() && endA.getTime() > startB.getTime();
}

export class CreateTicketService {
  async execute({
    title,
    description,
    scheduledAt,
    customerId,
    technicianId,
    serviceIds,
    userRole,
  }: Request) {
    if (userRole === "TECHNICIAN") {
      throw new AppError(
        "Técnicos não têm permissão para criar chamados.",
        403,
      );
    }

    if (Number.isNaN(scheduledAt.getTime())) {
      throw new AppError("Data e horário de agendamento inválidos.", 400);
    }

    if (scheduledAt.getTime() <= Date.now()) {
      throw new AppError("O horário de agendamento deve ser futuro.", 400);
    }

    const { slot: requestedSlot, minutes } = getSaoPauloHourSlot(scheduledAt);
    if (minutes !== "00") {
      throw new AppError(
        "O agendamento deve iniciar em bloco fechado de 1 hora (ex.: 08:00, 09:00) no fuso America/Sao_Paulo.",
        400,
      );
    }

    const slotStart = scheduledAt;
    const slotEnd = new Date(slotStart.getTime() + ONE_HOUR_MS);

    const uniqueServiceIds = [...new Set(serviceIds)];
    if (uniqueServiceIds.length === 0) {
      throw new AppError("Selecione pelo menos um serviço válido.", 400);
    }

    const services = await prisma.service.findMany({
      where: { id: { in: uniqueServiceIds } },
    });

    if (services.length !== uniqueServiceIds.length) {
      throw new AppError("Um ou mais serviços não foram encontrados.", 400);
    }

    const inactiveService = services.find((srv) => !srv.isActive);
    if (inactiveService) {
      throw new AppError(
        `Serviço inativo não pode ser selecionado: ${inactiveService.title}.`,
        400,
      );
    }

    const ticket = await prisma.$transaction(async (tx) => {
      // Busca chamados ativos que possam sobrepor o bloco [slotStart - 1h, slotEnd)
      const windowStart = new Date(slotStart.getTime() - ONE_HOUR_MS);

      const technicians = await tx.user.findMany({
        where: {
          role: "TECHNICIAN",
          ...(technicianId ? { id: technicianId } : {}),
        },
        select: {
          id: true,
          availableHours: true,
          createdAt: true,
          _count: {
            select: {
              technicianTickets: {
                where: {
                  status: { in: ["OPEN", "IN_PROGRESS"] },
                },
              },
            },
          },
          technicianTickets: {
            where: {
              status: { in: ["OPEN", "IN_PROGRESS"] },
              scheduledAt: {
                gt: windowStart,
                lt: slotEnd,
              },
            },
            select: {
              id: true,
              scheduledAt: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      });

      if (technicianId && technicians.length === 0) {
        throw new AppError("Técnico selecionado é inválido.", 400);
      }

      if (technicians.length === 0) {
        throw new AppError("Nenhum técnico cadastrado no sistema.", 400);
      }

      // Filtra estritamente: horário no availableHours (se configurado) + sem conflito na janela de 1h
      const availableWithoutConflict = technicians.filter((tech) => {
        const matchesSchedule =
          Array.isArray(tech.availableHours) &&
          tech.availableHours.length > 0 &&
          tech.availableHours.includes(requestedSlot);

        if (!matchesSchedule) {
          return false;
        }

        const conflicts = tech.technicianTickets.some((existing) => {
          const existingStart = new Date(existing.scheduledAt);
          const existingEnd = new Date(existingStart.getTime() + ONE_HOUR_MS);
          return hasOverlap(slotStart, slotEnd, existingStart, existingEnd);
        });

        return !conflicts;
      });

      if (availableWithoutConflict.length === 0) {
        throw new AppError(
          `Nenhum técnico disponível para o bloco de 1h às ${requestedSlot} (America/Sao_Paulo) no horário solicitado.`,
          409,
        );
      }

      availableWithoutConflict.sort((a, b) => {
        const loadDiff =
          a._count.technicianTickets - b._count.technicianTickets;
        if (loadDiff !== 0) return loadDiff;
        return a.createdAt.getTime() - b.createdAt.getTime();
      });

      const assignedTechnicianId = availableWithoutConflict[0].id;

      return tx.ticket.create({
        data: {
          title,
          description,
          scheduledAt: slotStart,
          customerId,
          technicianId: assignedTechnicianId,
          services: {
            create: services.map((service) => ({
              serviceId: service.id,
              price: service.price,
            })),
          },
        },
        include: {
          customer: { select: { id: true, name: true, email: true } },
          technician: { select: { id: true, name: true, email: true } },
          services: { include: { service: true } },
        },
      });
    });

    return ticket;
  }
}
