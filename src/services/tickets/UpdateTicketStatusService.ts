import { TicketStatus } from "@prisma/client";
import { prisma } from "@/database/prisma";
import { AppError } from "@/utils/AppError";

interface Request {
  ticketId: string;
  status: TicketStatus;
  userId: string;
  userRole: string;
}

const ALLOWED_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  OPEN: ["IN_PROGRESS", "CLOSED"],
  IN_PROGRESS: ["CLOSED"],
  CLOSED: [],
};

export class UpdateTicketStatusService {
  async execute({ ticketId, status, userId, userRole }: Request) {
    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
    });

    if (!ticket) {
      throw new AppError("Chamado não encontrado.", 404);
    }

    if (userRole !== "ADMIN" && ticket.technicianId !== userId) {
      throw new AppError(
        "Acesso negado: Você só pode alterar o status de chamados atribuídos a você.",
        403,
      );
    }

    if (
      ticket.status !== status &&
      !ALLOWED_TRANSITIONS[ticket.status].includes(status)
    ) {
      throw new AppError(
        `Transição de status inválida de ${ticket.status} para ${status}.`,
        400,
      );
    }

    const updatedTicket = await prisma.ticket.update({
      where: { id: ticketId },
      data: { status },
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

    return updatedTicket;
  }
}
