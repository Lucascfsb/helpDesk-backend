import request from "supertest";
import { hash } from "bcryptjs";
import { app } from "@/app";
import { prisma } from "@/database/prisma";

function futureIsoAtUtcHour(utcHour: number, daysAhead = 2): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  d.setUTCHours(utcHour, 0, 0, 0);
  return d.toISOString();
}

describe("Módulo de Chamados (Tickets)", () => {
  let adminToken: string;
  let technicianToken: string;
  let customerToken: string;

  let technicianId: string;
  let serviceId: string;
  let ticketId: string;

  const validSlotIso = futureIsoAtUtcHour(12); // 09:00 em America/Sao_Paulo
  const secondaryValidSlotIso = futureIsoAtUtcHour(14); // 11:00 em America/Sao_Paulo
  const unavailableSlotIso = futureIsoAtUtcHour(6); // 03:00 em America/Sao_Paulo

  beforeAll(async () => {
    await prisma.ticketService.deleteMany();
    await prisma.ticket.deleteMany();
    await prisma.service.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await hash("123456", 8);

    await prisma.user.create({
      data: {
        name: "Admin Ticket",
        email: "admin.ticket@teste.com",
        password: passwordHash,
        role: "ADMIN",
      },
    });

    const adminLogin = await request(app).post("/sessions").send({
      email: "admin.ticket@teste.com",
      password: "123456",
    });
    adminToken = adminLogin.body.token || adminLogin.body.accessToken;

    const techUser = await prisma.user.create({
      data: {
        name: "Técnico Responsável",
        email: "tech.ticket@teste.com",
        password: passwordHash,
        availableHours: ["08:00", "09:00", "11:00"],
        role: "TECHNICIAN",
      },
    });
    technicianId = techUser.id;

    const techLogin = await request(app).post("/sessions").send({
      email: "tech.ticket@teste.com",
      password: "123456",
    });
    technicianToken = techLogin.body.token || techLogin.body.accessToken;

    await prisma.user.create({
      data: {
        name: "Cliente Chamado",
        email: "cliente.ticket@teste.com",
        password: passwordHash,
        role: "CUSTOMER",
      },
    });

    const custLogin = await request(app).post("/sessions").send({
      email: "cliente.ticket@teste.com",
      password: "123456",
    });
    customerToken = custLogin.body.token || custLogin.body.accessToken;

    const serviceRes = await request(app)
      .post("/services")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Formatação de SO",
        description: "Instalação do Windows/Linux",
        category: "Software",
        price: 150,
      });

    serviceId = serviceRes.body.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("Cliente deve criar um novo chamado", async () => {
    const response = await request(app)
      .post("/tickets")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        title: "Formatação Urgente",
        description: "Lentidão geral no sistema",
        scheduledAt: validSlotIso,
        technicianId,
        serviceIds: [serviceId],
      });

    expect(response.status).toBe(201);
    expect(response.body).toHaveProperty("id");
    expect(response.body.status).toBe("OPEN");
    ticketId = response.body.id;
  });

  it("Bloqueio: Técnico NÃO deve conseguir criar chamados", async () => {
    const response = await request(app)
      .post("/tickets")
      .set("Authorization", `Bearer ${technicianToken}`)
      .send({
        title: "Criado pelo Técnico",
        scheduledAt: secondaryValidSlotIso,
        technicianId,
        serviceIds: [serviceId],
      });

    expect(response.status).toBe(403);
  });

  it("Técnico deve visualizar apenas os chamados atribuídos a ele", async () => {
    const response = await request(app)
      .get("/tickets")
      .set("Authorization", `Bearer ${technicianToken}`);

    expect(response.status).toBe(200);
    expect(response.body.length).toBe(1);
    expect(response.body[0].id).toBe(ticketId);
  });

  it("Técnico deve alterar o status do chamado para IN_PROGRESS", async () => {
    const response = await request(app)
      .patch(`/tickets/${ticketId}/status`)
      .set("Authorization", `Bearer ${technicianToken}`)
      .send({ status: "IN_PROGRESS" });

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("IN_PROGRESS");
  });

  it("Técnico deve adicionar um serviço extra ao chamado", async () => {
    const extraServiceRes = await request(app)
      .post("/services")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Limpeza de Cooler",
        category: "Hardware",
        price: 50,
      });

    const response = await request(app)
      .patch(`/tickets/${ticketId}/services`)
      .set("Authorization", `Bearer ${technicianToken}`)
      .send({ serviceIds: [extraServiceRes.body.id] });

    expect(response.status).toBe(200);
    expect(response.body.services.length).toBe(2);
  });

  it("Não deve criar chamado se o técnico não existir", async () => {
    const response = await request(app)
      .post("/tickets")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        title: "Sem Técnico",
        scheduledAt: secondaryValidSlotIso,
        technicianId: "00000000-0000-0000-0000-000000000000",
        serviceIds: [serviceId],
      });

    expect(response.status).toBe(400);
  });

  it("Não deve alterar status de chamado inexistente", async () => {
    const response = await request(app)
      .patch("/tickets/00000000-0000-0000-0000-000000000000/status")
      .set("Authorization", `Bearer ${technicianToken}`)
      .send({ status: "CLOSED" });

    expect(response.status).toBe(404);
  });

  it("Não deve adicionar serviço a um chamado inexistente", async () => {
    const response = await request(app)
      .patch("/tickets/00000000-0000-0000-0000-000000000000/services")
      .set("Authorization", `Bearer ${technicianToken}`)
      .send({ serviceIds: [serviceId] });

    expect(response.status).toBe(404);
  });

  it("Não deve criar chamado se algum dos serviços informados não existir", async () => {
    const response = await request(app)
      .post("/tickets")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        title: "Chamado Serviço Inexistente",
        scheduledAt: secondaryValidSlotIso,
        technicianId,
        serviceIds: ["00000000-0000-0000-0000-000000000000"],
      });

    expect(response.status).toBe(400);
  });

  it("Não deve adicionar serviço inexistente a um chamado", async () => {
    const response = await request(app)
      .patch(`/tickets/${ticketId}/services`)
      .set("Authorization", `Bearer ${technicianToken}`)
      .send({ serviceIds: ["00000000-0000-0000-0000-000000000000"] });

    expect(response.status).toBe(400);
  });

  it("Não deve criar chamado quando nenhum técnico está disponível no bloco de 1h (409)", async () => {
    const response = await request(app)
      .post("/tickets")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        title: "Horário sem técnico",
        description: "03:00 em America/Sao_Paulo",
        scheduledAt: unavailableSlotIso,
        serviceIds: [serviceId],
      });

    expect(response.status).toBe(409);
  });

  it("Não deve criar chamado conflitante no mesmo bloco de 1h para o mesmo técnico (409)", async () => {
    const response = await request(app)
      .post("/tickets")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        title: "Conflito no mesmo bloco",
        scheduledAt: validSlotIso,
        technicianId,
        serviceIds: [serviceId],
      });

    expect(response.status).toBe(409);
  });

  it("Não deve criar chamado nem adicionar serviço quando o serviço estiver inativo (400)", async () => {
    const inactiveServiceRes = await request(app)
      .post("/services")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Serviço Desativado",
        category: "Software",
        price: 80,
      });

    const inactiveServiceId = inactiveServiceRes.body.id;

    await request(app)
      .delete(`/services/${inactiveServiceId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    const createRes = await request(app)
      .post("/tickets")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        title: "Chamado com serviço inativo",
        scheduledAt: secondaryValidSlotIso,
        technicianId,
        serviceIds: [inactiveServiceId],
      });

    expect(createRes.status).toBe(400);

    const addRes = await request(app)
      .patch(`/tickets/${ticketId}/services`)
      .set("Authorization", `Bearer ${technicianToken}`)
      .send({ serviceIds: [inactiveServiceId] });

    expect(addRes.status).toBe(400);
  });

  it("Não deve adicionar serviço duplicado ao mesmo chamado (400)", async () => {
    const response = await request(app)
      .patch(`/tickets/${ticketId}/services`)
      .set("Authorization", `Bearer ${technicianToken}`)
      .send({ serviceIds: [serviceId] });

    expect(response.status).toBe(400);
  });

  it("Não deve alterar status nem adicionar serviço em chamado CLOSED (400)", async () => {
    const closeRes = await request(app)
      .patch(`/tickets/${ticketId}/status`)
      .set("Authorization", `Bearer ${technicianToken}`)
      .send({ status: "CLOSED" });

    expect(closeRes.status).toBe(200);
    expect(closeRes.body.status).toBe("CLOSED");

    const reopenRes = await request(app)
      .patch(`/tickets/${ticketId}/status`)
      .set("Authorization", `Bearer ${technicianToken}`)
      .send({ status: "IN_PROGRESS" });

    expect(reopenRes.status).toBe(400);

    const anotherServiceRes = await request(app)
      .post("/services")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Backup em Nuvem",
        category: "Redes",
        price: 90,
      });

    const addAfterCloseRes = await request(app)
      .patch(`/tickets/${ticketId}/services`)
      .set("Authorization", `Bearer ${technicianToken}`)
      .send({ serviceIds: [anotherServiceRes.body.id] });

    expect(addAfterCloseRes.status).toBe(400);
  });
});
