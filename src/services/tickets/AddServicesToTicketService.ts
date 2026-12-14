import { prisma } from "@/database/prisma";
import { AppError } from "@/utils/AppError";

interface Request {
  ticketId: string;
  serviceIds: string[];
  userId: string;
  userRole: string;
}

export class AddServiceToTicketService {
  async execute({ ticketId, serviceIds, userId, userRole }: Request) {
    if (userRole === "CUSTOMER") {
      throw new AppError(
        "Acesso negado: Clientes não podem alterar chamados após a criação.",
        403,
      );
    }

    if (userRole !== "ADMIN" && userRole !== "TECHNICIAN") {
      throw new AppError("Acesso negado.", 403);
    }

    if (serviceIds.length === 0) {
      throw new AppError("Informe ao menos um serviço válido.", 400);
    }

    const uniqueServiceIds = [...new Set(serviceIds)];

    const updatedTicket = await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findUnique({
        where: { id: ticketId },
      });

      if (!ticket) {
        throw new AppError("Chamado não encontrado.", 404);
      }

      if (ticket.status === "CLOSED") {
        throw new AppError(
          "Não é possível adicionar serviços a um chamado encerrado.",
          400,
        );
      }

      if (userRole === "TECHNICIAN" && ticket.technicianId !== userId) {
        throw new AppError(
          "Acesso negado: Você só pode adicionar serviços a chamados atribuídos a você.",
          403,
        );
      }

      const services = await tx.service.findMany({
        where: { id: { in: uniqueServiceIds } },
      });

      if (services.length !== uniqueServiceIds.length) {
        throw new AppError("Um ou mais serviços não foram encontrados.", 400);
      }

      const inactiveService = services.find((srv) => !srv.isActive);
      if (inactiveService) {
        throw new AppError(
          `Serviço inativo não pode ser adicionado: ${inactiveService.title}.`,
          400,
        );
      }

      const existingLinks = await tx.ticketService.findMany({
        where: {
          ticketId,
          serviceId: { in: uniqueServiceIds },
        },
      });

      if (existingLinks.length > 0) {
        throw new AppError(
          "Um ou mais serviços já estão vinculados a este chamado.",
          400,
        );
      }

      await tx.ticketService.createMany({
        data: services.map((srv) => ({
          ticketId,
          serviceId: srv.id,
          price: srv.price,
        })),
      });

      return tx.ticket.findUniqueOrThrow({
        where: { id: ticketId },
        include: {
          customer: {
            select: { id: true, name: true, email: true, avatarUrl: true },
          },
          technician: {
            select: { id: true, name: true, email: true, avatarUrl: true },
          },
          services: {
            include: { service: true },
          },
        },
      });
    });

    return updatedTicket;
  }
}
