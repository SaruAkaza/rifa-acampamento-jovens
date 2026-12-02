import { afterEach, describe, expect, it } from "vitest";
import { createCore } from "../index";
import { DEFAULT_ORGANIZER } from "../seed";
import type { CoreDependencies, EmailMessage, EmailNotifier } from "../types";
import { createIsolatedTestDb, type IsolatedTestDb } from "./test-db";

const activeDbs: IsolatedTestDb[] = [];

async function setupTest(options?: Omit<CoreDependencies, "prisma">) {
  const db = await createIsolatedTestDb();
  activeDbs.push(db);
  const core = createCore({ prisma: db.prisma, ...options });
  await core.seedInitialData();

  const auth = await core.authenticateOrganizer({
    email: DEFAULT_ORGANIZER.email,
    password: DEFAULT_ORGANIZER.passwordPlain,
  });
  if (!auth.ok) {
    throw new Error("Falha ao autenticar Organizador padrão no teste.");
  }

  const campaigns = await core.listOrganizerCampaigns(auth.data.id);
  if (!campaigns.ok || campaigns.data.length === 0) {
    throw new Error("Falha ao listar Campanha padrão no teste.");
  }

  return {
    db,
    core,
    organizer: auth.data,
    campaign: campaigns.data[0],
  };
}

afterEach(async () => {
  while (activeDbs.length > 0) {
    const db = activeDbs.pop();
    if (db) {
      await db.cleanup();
    }
  }
});

describe("Core — Painel de Pedidos, Confirmação Manual e WhatsApp em 1 Clique", () => {
  it("calcula indicadores da Campanha em tempo real e reconcilia Reservas expiradas ao carregar o painel", async () => {
    let now = new Date("2026-09-01T12:00:00.000Z");
    let seed = 0;
    const { core, organizer, campaign } = await setupTest({
      clock: () => now,
      random: () => {
        seed = (seed + 0.137) % 1;
        return seed;
      },
    });

    // Pedido 1: pago via simulador (2 Números = R$ 40,00 = 4000 centavos)
    const paidOrder = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [1, 2],
      participantName: "Maria Eduarda",
      participantWhatsapp: "11988881111",
      paymentMethod: "PIX",
    });
    expect(paidOrder.ok).toBe(true);
    if (!paidOrder.ok) return;

    const simulated = await core.simulatePaymentApproval(paidOrder.data.publicCode);
    expect(simulated.ok).toBe(true);

    // Pedido 2: criado às 12:00, expira em 30 min -> estará expirado às 12:35
    const soonExpiredOrder = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [3, 4, 5],
      participantName: "Pedro Henrique",
      participantWhatsapp: "11988882222",
      paymentMethod: "PIX",
    });
    expect(soonExpiredOrder.ok).toBe(true);
    if (!soonExpiredOrder.ok) return;

    // Avança 20 minutos (12:20) e cria Pedido 3: ainda estará RESERVED às 12:35 (expira 12:50)
    now = new Date("2026-09-01T12:20:00.000Z");
    const activeReservedOrder = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [6, 7],
      participantName: "Lucas Ferreira",
      participantWhatsapp: "11988883333",
      paymentMethod: "CASH",
    });
    expect(activeReservedOrder.ok).toBe(true);
    if (!activeReservedOrder.ok) return;

    // Avança para 12:35 (Pedido 2 venceu; Pedido 3 continua reservado)
    now = new Date("2026-09-01T12:35:00.000Z");

    const panelResult = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id);
    expect(panelResult.ok).toBe(true);
    if (!panelResult.ok) return;

    expect(panelResult.data.indicators).toEqual({
      confirmedRevenueCents: 4000,
      pendingReservedCents: 4000,
      counters: {
        total: 500,
        available: 496,
        reserved: 2,
        paid: 2,
      },
      pendingWhatsappCount: 1,
      totalOrdersCount: 3,
    });

    const expiredItem = panelResult.data.orders.find(
      (item) => item.publicCode === soonExpiredOrder.data.publicCode,
    );
    expect(expiredItem?.status).toBe("EXPIRED");
    expect(expiredItem?.numbers.map((n) => n.number)).toEqual([3, 4, 5]);
    expect(expiredItem?.whatsappConfirmationUrl).toBeNull();

    const paidItem = panelResult.data.orders.find(
      (item) => item.publicCode === paidOrder.data.publicCode,
    );
    expect(paidItem?.status).toBe("PAID");
    expect(paidItem?.whatsappStatus).toBe("PENDING");
    expect(paidItem?.whatsappConfirmationUrl).toContain("https://wa.me/5511988881111?text=");

    const unauthorized = await core.getOrganizerCampaignOrdersPanel("invalido", campaign.id);
    expect(unauthorized).toEqual({
      ok: false,
      error: {
        code: "UNAUTHORIZED",
        message: "Sessão de Organizador necessária ou expirada.",
      },
    });

    const notFound = await core.getOrganizerCampaignOrdersPanel(organizer.id, "campanha-inexistente");
    expect(notFound).toEqual({
      ok: false,
      error: {
        code: "CAMPAIGN_NOT_FOUND",
        message: "Campanha não encontrada.",
      },
    });
  });

  it("busca por nome do Participante, WhatsApp ou Número e filtra por status, método e status de WhatsApp preservando os indicadores", async () => {
    const { core, organizer, campaign } = await setupTest();

    const orderJoao = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [7, 42],
      participantName: "João da Silva",
      participantWhatsapp: "11988887777",
      paymentMethod: "PIX",
    });
    const orderMaria = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [17, 18],
      participantName: "Maria Clara",
      participantWhatsapp: "21977776666",
      paymentMethod: "CASH",
    });
    const orderCarlos = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [100],
      participantName: "Carlos Eduardo",
      participantWhatsapp: "31955554444",
      paymentMethod: "PIX",
    });

    expect(orderJoao.ok && orderMaria.ok && orderCarlos.ok).toBe(true);
    if (!orderJoao.ok || !orderMaria.ok || !orderCarlos.ok) return;

    await core.simulatePaymentApproval(orderJoao.data.publicCode);

    // Busca por nome sem acento e case-insensitive
    const byName = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id, {
      search: "joao",
    });
    expect(byName.ok).toBe(true);
    if (!byName.ok) return;
    expect(byName.data.orders.map((o) => o.publicCode)).toEqual([orderJoao.data.publicCode]);
    // Indicadores devem refletir todos os Pedidos da Campanha mesmo com filtro ativo
    expect(byName.data.indicators.totalOrdersCount).toBe(3);
    expect(byName.data.indicators.confirmedRevenueCents).toBe(4000);
    expect(byName.data.indicators.pendingReservedCents).toBe(6000);

    // Busca por WhatsApp formatado e com DDI 55
    const byWhatsappFormatted = await core.getOrganizerCampaignOrdersPanel(
      organizer.id,
      campaign.id,
      { search: "(21) 97777-6666" },
    );
    expect(byWhatsappFormatted.ok).toBe(true);
    if (!byWhatsappFormatted.ok) return;
    expect(byWhatsappFormatted.data.orders.map((o) => o.publicCode)).toEqual([
      orderMaria.data.publicCode,
    ]);

    const byWhatsappWithCountry = await core.getOrganizerCampaignOrdersPanel(
      organizer.id,
      campaign.id,
      { search: "5531955554444" },
    );
    expect(byWhatsappWithCountry.ok).toBe(true);
    if (!byWhatsappWithCountry.ok) return;
    expect(byWhatsappWithCountry.data.orders.map((o) => o.publicCode)).toEqual([
      orderCarlos.data.publicCode,
    ]);

    // Busca por Número formatado ("007") e sem zeros à esquerda ("7") não confunde com "017"
    const byPaddedNumber = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id, {
      search: "007",
    });
    expect(byPaddedNumber.ok).toBe(true);
    if (!byPaddedNumber.ok) return;
    expect(byPaddedNumber.data.orders.map((o) => o.publicCode)).toEqual([
      orderJoao.data.publicCode,
    ]);

    const byRawNumber = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id, {
      search: "7",
    });
    expect(byRawNumber.ok).toBe(true);
    if (!byRawNumber.ok) return;
    expect(byRawNumber.data.orders.map((o) => o.publicCode)).toEqual([
      orderJoao.data.publicCode,
    ]);

    // Filtros por status, método de pagamento e status de WhatsApp
    const cashReserved = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id, {
      status: "RESERVED",
      paymentMethod: "CASH",
    });
    expect(cashReserved.ok).toBe(true);
    if (!cashReserved.ok) return;
    expect(cashReserved.data.orders.map((o) => o.publicCode)).toEqual([
      orderMaria.data.publicCode,
    ]);

    const paidWhatsappPending = await core.getOrganizerCampaignOrdersPanel(
      organizer.id,
      campaign.id,
      {
        status: "PAID",
        whatsappStatus: "PENDING",
      },
    );
    expect(paidWhatsappPending.ok).toBe(true);
    if (!paidWhatsappPending.ok) return;
    expect(paidWhatsappPending.data.orders.map((o) => o.publicCode)).toEqual([
      orderJoao.data.publicCode,
    ]);

    const whatsappSent = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id, {
      whatsappStatus: "SENT",
    });
    expect(whatsappSent.ok).toBe(true);
    if (!whatsappSent.ok) return;
    expect(whatsappSent.data.orders).toEqual([]);
  });

  it("confirma manualmente Pedido pendente (Pix Estático ou Dinheiro), registra Organizador e dispara e-mail opcional de forma idempotente", async () => {
    let now = new Date("2026-09-02T14:00:00.000Z");
    const sentEmails: EmailMessage[] = [];
    const mailer: EmailNotifier = {
      send: async (message) => {
        sentEmails.push(message);
      },
    };
    const { core, organizer, campaign } = await setupTest({
      clock: () => now,
      mailer,
    });

    const created = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [12, 13],
      participantName: "Fernanda Costa",
      participantWhatsapp: "11991112222",
      participantEmail: "fernanda@exemplo.org",
      paymentMethod: "CASH",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const initialPanel = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id);
    expect(initialPanel.ok).toBe(true);
    if (!initialPanel.ok) return;
    const orderItem = initialPanel.data.orders[0];
    expect(orderItem.status).toBe("RESERVED");

    now = new Date("2026-09-02T14:05:00.000Z");
    const confirmed = await core.confirmOrderPaymentManually(organizer.id, orderItem.id, {
      receiptBaseUrl: "https://igreja.exemplo.org",
    });
    expect(confirmed.ok).toBe(true);
    if (!confirmed.ok) return;

    expect(confirmed.data.status).toBe("PAID");
    expect(confirmed.data.paidAt).toBe("2026-09-02T14:05:00.000Z");
    expect(confirmed.data.confirmedByOrganizer).toEqual({
      id: organizer.id,
      name: organizer.name,
    });
    expect(confirmed.data.whatsappStatus).toBe("PENDING");
    expect(confirmed.data.whatsappConfirmationUrl).toContain(
      encodeURIComponent(`https://igreja.exemplo.org/pedidos/${created.data.publicCode}`),
    );
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toBe("fernanda@exemplo.org");

    // Idempotência: confirmar novamente não altera paidAt nem reenvia e-mail
    now = new Date("2026-09-02T14:10:00.000Z");
    const secondConfirm = await core.confirmOrderPaymentManually(organizer.id, orderItem.id);
    expect(secondConfirm.ok).toBe(true);
    if (!secondConfirm.ok) return;
    expect(secondConfirm.data.paidAt).toBe("2026-09-02T14:05:00.000Z");
    expect(sentEmails).toHaveLength(1);

    // Painel e grade pública refletem Número Pago
    const publicCampaign = await core.getPublicCampaignBySlug(campaign.slug);
    expect(publicCampaign?.counters).toEqual({
      total: 500,
      available: 498,
      reserved: 0,
      paid: 2,
    });
  });

  it("cancela Reserva pendente liberando os Números imediatamente e rejeita cancelamento de Pedido Pago", async () => {
    const { core, organizer, campaign } = await setupTest();

    const reserved = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [20, 21],
      participantName: "Marcos Vinicius",
      participantWhatsapp: "11992223333",
      paymentMethod: "PIX",
    });
    const paid = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [22],
      participantName: "Julia Mendes",
      participantWhatsapp: "11993334444",
      paymentMethod: "PIX",
    });
    expect(reserved.ok && paid.ok).toBe(true);
    if (!reserved.ok || !paid.ok) return;

    await core.simulatePaymentApproval(paid.data.publicCode);

    const panel = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id);
    expect(panel.ok).toBe(true);
    if (!panel.ok) return;

    const reservedItem = panel.data.orders.find((o) => o.publicCode === reserved.data.publicCode)!;
    const paidItem = panel.data.orders.find((o) => o.publicCode === paid.data.publicCode)!;

    const cancelled = await core.cancelOrderReservation(organizer.id, reservedItem.id);
    expect(cancelled.ok).toBe(true);
    if (!cancelled.ok) return;
    expect(cancelled.data.status).toBe("CANCELLED");
    expect(cancelled.data.numbers.map((n) => n.number)).toEqual([20, 21]);

    // Números 20 e 21 devem estar imediatamente disponíveis para outro Participante
    const reordered = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [20, 21],
      participantName: "Beatriz Alves",
      participantWhatsapp: "11994445555",
      paymentMethod: "PIX",
    });
    expect(reordered.ok).toBe(true);

    // Confirmar um Pedido cancelado deve falhar
    const confirmCancelled = await core.confirmOrderPaymentManually(organizer.id, reservedItem.id);
    expect(confirmCancelled.ok).toBe(false);
    if (!confirmCancelled.ok) {
      expect(confirmCancelled.error.code).toBe("ORDER_NOT_PAYABLE");
    }

    // Cancelar Pedido já Pago deve falhar
    const cancelPaid = await core.cancelOrderReservation(organizer.id, paidItem.id);
    expect(cancelPaid.ok).toBe(false);
    if (!cancelPaid.ok) {
      expect(cancelPaid.error.code).toBe("ORDER_NOT_CANCELLABLE");
    }
  });

  it("reativa e confirma Pedido recém-expirado quando Números estão livres, mas impede sobrescrita apontando conflitos exatos", async () => {
    let now = new Date("2026-09-03T10:00:00.000Z");
    const { core, organizer, campaign } = await setupTest({
      clock: () => now,
    });

    const orderA = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [5, 6],
      participantName: "Aline Rocha",
      participantWhatsapp: "11981110001",
      paymentMethod: "PIX",
    });
    const orderB = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [10, 11, 12],
      participantName: "Bruno Almeida",
      participantWhatsapp: "11981110002",
      paymentMethod: "PIX",
    });
    expect(orderA.ok && orderB.ok).toBe(true);
    if (!orderA.ok || !orderB.ok) return;

    // Avança 35 min: ambos expiram
    now = new Date("2026-09-03T10:35:00.000Z");

    // Outro Participante pega apenas o Número 11 (conflitando com orderB, mas não com orderA)
    const orderC = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [11],
      participantName: "Camila Nogueira",
      participantWhatsapp: "11981110003",
      paymentMethod: "PIX",
    });
    expect(orderC.ok).toBe(true);

    const panel = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id);
    expect(panel.ok).toBe(true);
    if (!panel.ok) return;

    const itemA = panel.data.orders.find((o) => o.publicCode === orderA.data.publicCode)!;
    const itemB = panel.data.orders.find((o) => o.publicCode === orderB.data.publicCode)!;
    expect(itemA.status).toBe("EXPIRED");
    expect(itemB.status).toBe("EXPIRED");

    // Caso A: todos os Números livres -> reativa e confirma
    const reactivated = await core.confirmOrderPaymentManually(organizer.id, itemA.id);
    expect(reactivated.ok).toBe(true);
    if (!reactivated.ok) return;
    expect(reactivated.data.status).toBe("PAID");
    expect(reactivated.data.confirmedByOrganizer).toEqual({
      id: organizer.id,
      name: organizer.name,
    });
    expect(reactivated.data.numbers.map((n) => n.number)).toEqual([5, 6]);

    // Caso B: Número 11 já ocupado por Camila -> bloqueia sem sobrescrever e informa exatamente o 11
    const conflicted = await core.confirmOrderPaymentManually(organizer.id, itemB.id);
    expect(conflicted.ok).toBe(false);
    if (!conflicted.ok) {
      expect(conflicted.error.code).toBe("PAYMENT_CONFLICT");
      expect(conflicted.error.unavailableNumbers).toEqual([11]);
      expect(conflicted.error.message).toContain("011");
    }

    // Verifica que a grade pública manteve 5 e 6 pagos para Aline e 11 reservado para Camila
    const publicDetail = await core.getPublicCampaignBySlug(campaign.slug);
    expect(publicDetail?.numbers.find((n) => n.number === 5)?.status).toBe("PAID");
    expect(publicDetail?.numbers.find((n) => n.number === 5)?.participantName).toBe("Aline Rocha");
    expect(publicDetail?.numbers.find((n) => n.number === 11)?.status).toBe("RESERVED");
    expect(publicDetail?.numbers.find((n) => n.number === 11)?.participantName).toBe("Camila Nogueira");
    expect(publicDetail?.numbers.find((n) => n.number === 10)?.status).toBe("AVAILABLE");
  });

  it("gera mensagem/URL oficial do WhatsApp em 1 clique para Pedidos Pagos e permite alternar entre WhatsApp enviado e Pendente", async () => {
    let now = new Date("2026-09-04T15:00:00.000Z");
    const { core, organizer, campaign } = await setupTest({
      clock: () => now,
    });

    const reserved = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [30, 31],
      participantName: "Helena Martins",
      participantWhatsapp: "(11) 98765-4321",
      paymentMethod: "PIX",
    });
    expect(reserved.ok).toBe(true);
    if (!reserved.ok) return;

    const panelBefore = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id);
    expect(panelBefore.ok).toBe(true);
    if (!panelBefore.ok) return;
    const orderId = panelBefore.data.orders[0].id;

    // Não permite enviar WhatsApp enquanto ainda está RESERVED
    const notPaidSend = await core.sendOrderWhatsappConfirmation(organizer.id, orderId);
    expect(notPaidSend.ok).toBe(false);
    if (!notPaidSend.ok) {
      expect(notPaidSend.error.code).toBe("ORDER_NOT_PAID");
    }

    const notPaidToggle = await core.setOrderWhatsappStatus(organizer.id, orderId, "SENT");
    expect(notPaidToggle.ok).toBe(false);
    if (!notPaidToggle.ok) {
      expect(notPaidToggle.error.code).toBe("ORDER_NOT_PAID");
    }

    // Confirma o Pedido manualmente
    now = new Date("2026-09-04T15:05:00.000Z");
    const confirmed = await core.confirmOrderPaymentManually(organizer.id, orderId);
    expect(confirmed.ok).toBe(true);

    // Envia confirmação no WhatsApp em 1 clique
    now = new Date("2026-09-04T15:06:00.000Z");
    const sent = await core.sendOrderWhatsappConfirmation(organizer.id, orderId, {
      receiptBaseUrl: "https://acampamento.igreja.org/",
    });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;

    expect(sent.data.order.whatsappStatus).toBe("SENT");
    expect(sent.data.order.whatsappSentAt).toBe("2026-09-04T15:06:00.000Z");
    expect(sent.data.whatsappUrl.startsWith("https://wa.me/5511987654321?text=")).toBe(true);

    const parsedUrl = new URL(sent.data.whatsappUrl);
    const decodedText = parsedUrl.searchParams.get("text") ?? "";
    expect(decodedText).toBe(sent.data.whatsappMessage);
    expect(decodedText).toContain("Helena Martins");
    expect(decodedText).toContain("Acampamento de Jovens");
    expect(decodedText).toContain("030, 031");
    expect(decodedText).toContain("R$ 40,00");
    expect(decodedText).toContain(`https://acampamento.igreja.org/pedidos/${reserved.data.publicCode}`);

    // Painel atualiza contador de pendentes no WhatsApp para 0
    const panelAfterSend = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id);
    expect(panelAfterSend.ok).toBe(true);
    if (!panelAfterSend.ok) return;
    expect(panelAfterSend.data.indicators.pendingWhatsappCount).toBe(0);

    // Alterna manualmente de volta para Pendente
    const backToPending = await core.setOrderWhatsappStatus(organizer.id, orderId, "PENDING");
    expect(backToPending.ok).toBe(true);
    if (!backToPending.ok) return;
    expect(backToPending.data.whatsappStatus).toBe("PENDING");
    expect(backToPending.data.whatsappSentAt).toBeNull();

    const panelAfterReset = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id);
    expect(panelAfterReset.ok).toBe(true);
    if (!panelAfterReset.ok) return;
    expect(panelAfterReset.data.indicators.pendingWhatsappCount).toBe(1);

    // Alterna manualmente para WhatsApp enviado
    now = new Date("2026-09-04T15:10:00.000Z");
    const backToSent = await core.setOrderWhatsappStatus(organizer.id, orderId, "SENT");
    expect(backToSent.ok).toBe(true);
    if (!backToSent.ok) return;
    expect(backToSent.data.whatsappStatus).toBe("SENT");
    expect(backToSent.data.whatsappSentAt).toBe("2026-09-04T15:10:00.000Z");

    // Rejeita status inválido
    const invalidStatus = await core.setOrderWhatsappStatus(
      organizer.id,
      orderId,
      "INVALID" as unknown as "SENT",
    );
    expect(invalidStatus.ok).toBe(false);
    if (!invalidStatus.ok) {
      expect(invalidStatus.error.code).toBe("INVALID_WHATSAPP_STATUS");
    }
  });

  it("exclui permanentemente um Pedido (inclusive Pago), libera os Números para nova Reserva e atualiza painel/dashboard", async () => {
    const { core, organizer, campaign } = await setupTest();

    const paidOrder = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [3, 4],
      participantName: "Teste Exclusao",
      participantWhatsapp: "11997776655",
      paymentMethod: "PIX",
    });
    expect(paidOrder.ok).toBe(true);
    if (!paidOrder.ok) return;

    await core.simulatePaymentApproval(paidOrder.data.publicCode);

    const panelBefore = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id);
    expect(panelBefore.ok).toBe(true);
    if (!panelBefore.ok) return;
    expect(panelBefore.data.indicators.totalOrdersCount).toBe(1);
    expect(panelBefore.data.indicators.counters.paid).toBe(2);
    const targetOrder = panelBefore.data.orders[0];

    const unauth = await core.deleteOrder("organizador-inexistente", targetOrder.id);
    expect(unauth.ok).toBe(false);
    if (!unauth.ok) {
      expect(unauth.error.code).toBe("UNAUTHORIZED");
    }

    const notFound = await core.deleteOrder(organizer.id, "pedido-inexistente");
    expect(notFound.ok).toBe(false);
    if (!notFound.ok) {
      expect(notFound.error.code).toBe("ORDER_NOT_FOUND");
    }

    const deleted = await core.deleteOrder(organizer.id, targetOrder.id);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(deleted.data).toEqual({
      deletedOrderId: targetOrder.id,
      publicCode: targetOrder.publicCode,
      campaignId: campaign.id,
      releasedNumbersCount: 2,
    });

    expect(await core.getPublicOrderByCode(targetOrder.publicCode)).toBeNull();

    const panelAfter = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id);
    expect(panelAfter.ok).toBe(true);
    if (!panelAfter.ok) return;
    expect(panelAfter.data.orders).toEqual([]);
    expect(panelAfter.data.indicators.totalOrdersCount).toBe(0);
    expect(panelAfter.data.indicators.counters.paid).toBe(0);
    expect(panelAfter.data.indicators.confirmedRevenueCents).toBe(0);

    const dashboardAfter = await core.getOrganizerDashboard(organizer.id, {
      campaignId: campaign.id,
    });
    expect(dashboardAfter.ok).toBe(true);
    if (!dashboardAfter.ok) return;
    expect(dashboardAfter.data.kpis.paidOrdersCount).toBe(0);
    expect(dashboardAfter.data.kpis.confirmedGrossCents).toBe(0);

    // Números 3 e 4 foram liberados e podem ser reservados novamente
    const reordered = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [3, 4],
      participantName: "Novo Participante",
      participantWhatsapp: "11998887766",
      paymentMethod: "PIX",
    });
    expect(reordered.ok).toBe(true);
  });
});
