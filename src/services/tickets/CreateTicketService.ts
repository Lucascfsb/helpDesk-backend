import { prisma } from "@/database/prisma";
import { AppError } from "@/utils/AppError";

interface Request {
  title: string;
  description?: string;
  scheduledAt: Date;
  customerId: string;
  technicianId?: string;
  serviceIds: string[];
  userRole?: string;
}

function formatHourSlot(date: Date): string {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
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

    const services = await prisma.service.findMany({
      where: { id: { in: serviceIds } },
    });

    if (services.length === 0) {
      throw new AppError("Selecione pelo menos um serviço válido.", 400);
    }

    const ticket = await prisma.$transaction(async (tx) => {
      let assignedTechnicianId = technicianId;

      if (assignedTechnicianId) {
        const technician = await tx.user.findFirst({
          where: { id: assignedTechnicianId, role: "TECHNICIAN" },
        });

        if (!technician) {
          throw new AppError("Técnico selecionado é inválido.", 400);
        }
      } else {
        const technicians = await tx.user.findMany({
          where: { role: "TECHNICIAN" },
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
                scheduledAt,
              },
              select: { id: true },
            },
          },
          orderBy: { createdAt: "asc" },
        });

        if (technicians.length === 0) {
          throw new AppError("Nenhum técnico cadastrado no sistema.", 400);
        }

        const requestedSlot = formatHourSlot(scheduledAt);

        // 1. Técnicos sem conflito no mesmo horário e com horário compatível (se houver availableHours)
        const matchingAvailable = technicians.filter(
          (tech) =>
            tech.technicianTickets.length === 0 &&
            (tech.availableHours.length === 0 ||
              tech.availableHours.includes(requestedSlot)),
        );

        // 2. Fallback: qualquer técnico sem conflito exato no mesmo horário
        const nonConflicting =
          matchingAvailable.length > 0
            ? matchingAvailable
            : technicians.filter((tech) => tech.technicianTickets.length === 0);

        // 3. Último fallback: qualquer técnico existente (evita travar fluxo em testes/seed)
        const candidates =
          nonConflicting.length > 0 ? nonConflicting : technicians;

        candidates.sort((a, b) => {
          const loadDiff =
            a._count.technicianTickets - b._count.technicianTickets;
          if (loadDiff !== 0) return loadDiff;
          return a.createdAt.getTime() - b.createdAt.getTime();
        });

        assignedTechnicianId = candidates[0].id;
      }

      return tx.ticket.create({
        data: {
          title,
          description,
          scheduledAt,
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
