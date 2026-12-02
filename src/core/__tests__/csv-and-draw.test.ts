import { createHash } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { createCore } from "../index";
import { DEFAULT_ORGANIZER } from "../seed";
import type { CoreDependencies } from "../types";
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

describe("Core — Exportação CSV e Sorteio / Registro de Ganhador", () => {
  it("exporta CSV com BOM UTF-8, CRLF e exclusivamente Números Pagos ordenados, escapando células e neutralizando fórmulas", async () => {
    let now = new Date("2026-09-10T15:30:00.000Z"); // 12:30 BRT
    const { core, organizer, campaign } = await setupTest({
      clock: () => now,
    });

    // Pedido 1 (PAID, Pix, com e-mail e caracteres especiais no nome + tentativa de fórmula)
    const orderPix = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [12, 3],
      participantName: '=Maria "Silva", Jr.',
      participantWhatsapp: "(11) 99876-5432",
      participantEmail: "maria@igreja.org",
      paymentMethod: "PIX",
    });
    expect(orderPix.ok).toBe(true);
    if (!orderPix.ok) return;

    const confirmPix = await core.simulatePaymentApproval(orderPix.data.publicCode);
    expect(confirmPix.ok).toBe(true);

    // Avança 1 hora e confirma um pedido em Dinheiro sem e-mail
    now = new Date("2026-09-10T16:45:00.000Z"); // 13:45 BRT
    const orderCash = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [7],
      participantName: "João Pedro",
      participantWhatsapp: "11912345678",
      paymentMethod: "CASH",
    });
    expect(orderCash.ok).toBe(true);
    if (!orderCash.ok) return;

    const panelBefore = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id);
    expect(panelBefore.ok).toBe(true);
    if (!panelBefore.ok) return;
    const cashOrderRow = panelBefore.data.orders.find(
      (item) => item.publicCode === orderCash.data.publicCode,
    );
    expect(cashOrderRow).toBeDefined();
    if (!cashOrderRow) return;

    const confirmCash = await core.confirmOrderPaymentManually(organizer.id, cashOrderRow.id);
    expect(confirmCash.ok).toBe(true);

    // Pedido RESERVED (não pode entrar no CSV)
    const orderReserved = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [25],
      participantName: "Reserva Pendente",
      participantWhatsapp: "11955554444",
      paymentMethod: "PIX",
    });
    expect(orderReserved.ok).toBe(true);

    // Pedido CANCELLED (não pode entrar no CSV)
    const orderCancelled = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [30],
      participantName: "Reserva Cancelada",
      participantWhatsapp: "11933332222",
      paymentMethod: "CASH",
    });
    expect(orderCancelled.ok).toBe(true);
    if (!orderCancelled.ok) return;

    const panelWithReserved = await core.getOrganizerCampaignOrdersPanel(
      organizer.id,
      campaign.id,
    );
    expect(panelWithReserved.ok).toBe(true);
    if (!panelWithReserved.ok) return;
    const cancelTarget = panelWithReserved.data.orders.find(
      (item) => item.publicCode === orderCancelled.data.publicCode,
    );
    expect(cancelTarget).toBeDefined();
    if (!cancelTarget) return;
    await core.cancelOrderReservation(organizer.id, cancelTarget.id);

    // Pedido EXPIRED (cria uma reserva que vai expirar após 40 min)
    const orderToExpire = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [40],
      participantName: "Reserva Expirada",
      participantWhatsapp: "11922221111",
      paymentMethod: "PIX",
    });
    expect(orderToExpire.ok).toBe(true);

    now = new Date("2026-09-10T17:30:00.000Z");

    // Sessão inválida e campanha inexistente devem ser recusadas
    const unauth = await core.exportPaidNumbersCsv("invalido", campaign.id);
    expect(unauth.ok).toBe(false);
    if (!unauth.ok) {
      expect(unauth.error.code).toBe("UNAUTHORIZED");
    }

    const notFound = await core.exportPaidNumbersCsv(organizer.id, "campanha-inexistente");
    expect(notFound.ok).toBe(false);
    if (!notFound.ok) {
      expect(notFound.error.code).toBe("CAMPAIGN_NOT_FOUND");
    }

    const csvResult = await core.exportPaidNumbersCsv(organizer.id, campaign.id);
    expect(csvResult.ok).toBe(true);
    if (!csvResult.ok) return;

    expect(csvResult.data.filename).toBe(`numeros-pagos-${campaign.slug}.csv`);
    expect(csvResult.data.paidNumbersCount).toBe(3);
    expect(csvResult.data.content.startsWith("\uFEFF")).toBe(true);

    const withoutBom = csvResult.data.content.slice(1);
    const lines = withoutBom.split("\r\n");
    expect(lines).toEqual([
      "Número,Participante,WhatsApp,E-mail,Método de pagamento,Data de confirmação,Código do Pedido",
      `003,"'=Maria ""Silva"", Jr.",(11) 99876-5432,maria@igreja.org,Pix,10/09/2026 12:30,${orderPix.data.publicCode}`,
      `007,João Pedro,(11) 91234-5678,,Dinheiro,10/09/2026 13:45,${orderCash.data.publicCode}`,
      `012,"'=Maria ""Silva"", Jr.",(11) 99876-5432,maria@igreja.org,Pix,10/09/2026 12:30,${orderPix.data.publicCode}`,
    ]);
    expect(withoutBom).not.toContain("Reserva Pendente");
    expect(withoutBom).not.toContain("Reserva Cancelada");
    expect(withoutBom).not.toContain("Reserva Expirada");
  });

  it("registra ganhador manualmente para Número Pago vinculando Participante e encerrando a Campanha", async () => {
    const now = new Date("2026-09-12T20:15:00.000Z");
    const { core, organizer, campaign } = await setupTest({
      clock: () => now,
    });

    const paidOrder = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [18, 19],
      participantName: "Ana Paula Costa",
      participantWhatsapp: "(11) 98888-7777",
      paymentMethod: "PIX",
    });
    expect(paidOrder.ok).toBe(true);
    if (!paidOrder.ok) return;

    const approved = await core.simulatePaymentApproval(paidOrder.data.publicCode);
    expect(approved.ok).toBe(true);

    const drawResult = await core.registerManualCampaignWinner(organizer.id, campaign.id, {
      number: 19,
      note: "Loteria Federal concurso 5900",
    });
    expect(drawResult.ok).toBe(true);
    if (!drawResult.ok) return;

    expect(drawResult.data.campaignStatus).toBe("CLOSED");
    expect(drawResult.data.winner.number).toBe(19);
    expect(drawResult.data.winner.label).toBe("019");
    expect(drawResult.data.winner.participantName).toBe("Ana Paula Costa");
    expect(drawResult.data.winner.orderPublicCode).toBe(paidOrder.data.publicCode);
    expect(drawResult.data.winner.numberWasPaid).toBe(true);
    expect(drawResult.data.winner.drawMethod).toBe("MANUAL");
    expect(drawResult.data.winner.drawnAt).toBe(now.toISOString());
    expect(drawResult.data.winner.drawnByOrganizerName).toBe(organizer.name);
    expect(drawResult.data.winner.warning).toBeNull();
    expect(drawResult.data.winner.audit).toEqual({
      method: "MANUAL",
      drawnAt: now.toISOString(),
      organizerId: organizer.id,
      organizerName: organizer.name,
      numberWasPaid: true,
      numberStatusAtRegistration: "PAID",
      note: "Loteria Federal concurso 5900",
      eligiblePaidCount: null,
      selectedIndex: null,
      poolHash: null,
    });
  });

  it("sinaliza claramente no registro manual quando o Número informado está Reservado ou Disponível e valida erros de entrada", async () => {
    const now = new Date("2026-09-12T21:00:00.000Z");
    const { core, organizer, campaign } = await setupTest({
      clock: () => now,
    });

    const reservedOrder = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [45],
      participantName: "Carlos Reserva",
      participantWhatsapp: "(11) 97777-6666",
      paymentMethod: "PIX",
    });
    expect(reservedOrder.ok).toBe(true);
    if (!reservedOrder.ok) return;

    // 1) Número RESERVADO com closeCampaign: false
    const reservedWinner = await core.registerManualCampaignWinner(
      organizer.id,
      campaign.id,
      {
        number: 45,
        closeCampaign: false,
      },
    );
    expect(reservedWinner.ok).toBe(true);
    if (!reservedWinner.ok) return;

    expect(reservedWinner.data.campaignStatus).toBe("ACTIVE");
    expect(reservedWinner.data.winner.number).toBe(45);
    expect(reservedWinner.data.winner.participantName).toBe("Carlos Reserva");
    expect(reservedWinner.data.winner.orderPublicCode).toBe(reservedOrder.data.publicCode);
    expect(reservedWinner.data.winner.numberWasPaid).toBe(false);
    expect(reservedWinner.data.winner.audit.numberStatusAtRegistration).toBe("RESERVED");
    expect(reservedWinner.data.winner.warning).toMatch(/reservad|não está pago/i);

    // 2) Número DISPONÍVEL
    const availableWinner = await core.registerManualCampaignWinner(
      organizer.id,
      campaign.id,
      {
        number: 100,
        closeCampaign: false,
      },
    );
    expect(availableWinner.ok).toBe(true);
    if (!availableWinner.ok) return;

    expect(availableWinner.data.winner.number).toBe(100);
    expect(availableWinner.data.winner.participantName).toBeNull();
    expect(availableWinner.data.winner.orderPublicCode).toBeNull();
    expect(availableWinner.data.winner.numberWasPaid).toBe(false);
    expect(availableWinner.data.winner.audit.numberStatusAtRegistration).toBe("AVAILABLE");
    expect(availableWinner.data.winner.warning).toMatch(/disponível|não está pago/i);

    // 3) Validações de erro
    const invalidZero = await core.registerManualCampaignWinner(organizer.id, campaign.id, {
      number: 0,
    });
    expect(invalidZero.ok).toBe(false);
    if (!invalidZero.ok) expect(invalidZero.error.code).toBe("INVALID_WINNER_NUMBER");

    const invalidAbove = await core.registerManualCampaignWinner(organizer.id, campaign.id, {
      number: campaign.totalNumbers + 1,
    });
    expect(invalidAbove.ok).toBe(false);
    if (!invalidAbove.ok) expect(invalidAbove.error.code).toBe("INVALID_WINNER_NUMBER");

    const invalidDecimal = await core.registerManualCampaignWinner(
      organizer.id,
      campaign.id,
      { number: 12.5 },
    );
    expect(invalidDecimal.ok).toBe(false);
    if (!invalidDecimal.ok) expect(invalidDecimal.error.code).toBe("INVALID_WINNER_NUMBER");

    const notFound = await core.registerManualCampaignWinner(
      organizer.id,
      "campanha-inexistente",
      { number: 1 },
    );
    expect(notFound.ok).toBe(false);
    if (!notFound.ok) expect(notFound.error.code).toBe("CAMPAIGN_NOT_FOUND");

    const unauth = await core.registerManualCampaignWinner("invalido", campaign.id, {
      number: 1,
    });
    expect(unauth.ok).toBe(false);
    if (!unauth.ok) expect(unauth.error.code).toBe("UNAUTHORIZED");
  });

  it("recusa sortear aleatoriamente quando não há nenhum Número Pago", async () => {
    let now = new Date("2026-09-13T12:00:00.000Z");
    const { core, organizer, campaign } = await setupTest({
      clock: () => now,
    });

    // Cria uma reserva pendente e outra expirada (nenhum pago)
    const reservedOrder = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [1, 2],
      participantName: "Somente Reservado",
      participantWhatsapp: "(11) 96666-5555",
      paymentMethod: "PIX",
    });
    expect(reservedOrder.ok).toBe(true);

    now = new Date("2026-09-13T12:40:00.000Z");

    const drawResult = await core.drawRandomCampaignWinner(organizer.id, campaign.id);
    expect(drawResult.ok).toBe(false);
    if (!drawResult.ok) {
      expect(drawResult.error.code).toBe("NO_PAID_NUMBERS_FOR_DRAW");
    }

    const detailAfter = await core.getOrganizerCampaignById(organizer.id, campaign.id);
    expect(detailAfter.ok).toBe(true);
    if (detailAfter.ok) {
      expect(detailAfter.data.status).toBe("ACTIVE");
      expect(detailAfter.data.winner).toBeNull();
    }
  });

  it("sorteia aleatoriamente apenas entre Números Pagos e grava registro completo de auditoria", async () => {
    const now = new Date("2026-09-14T18:00:00.000Z");
    let randomCallCount = 0;
    const { core, organizer, campaign } = await setupTest({
      clock: () => now,
      random: () => {
        randomCallCount += 1;
        // Para geração de códigos públicos usa primeiros valores; no sorteio escolherá índice 1 de 3 -> 0.5
        return randomCallCount >= 20 ? 0.5 : 0.1;
      },
    });

    // Números pagos: 10, 20 e 30
    const paid1 = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [30, 10],
      participantName: "Beatriz Paga",
      participantWhatsapp: "(11) 95555-1111",
      paymentMethod: "PIX",
    });
    expect(paid1.ok).toBe(true);
    if (!paid1.ok) return;
    await core.simulatePaymentApproval(paid1.data.publicCode);

    const paid2 = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [20],
      participantName: "Daniel Pago",
      participantWhatsapp: "(11) 95555-2222",
      paymentMethod: "PIX",
    });
    expect(paid2.ok).toBe(true);
    if (!paid2.ok) return;
    await core.simulatePaymentApproval(paid2.data.publicCode);

    // Número reservado (não pode ser sorteado)
    const reserved = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [15],
      participantName: "Eduardo Reservado",
      participantWhatsapp: "(11) 95555-3333",
      paymentMethod: "CASH",
    });
    expect(reserved.ok).toBe(true);

    // Avança randomCallCount para garantir 0.5 no sorteio (índice 1 de [10, 20, 30] => Número 20)
    randomCallCount = 25;
    const drawResult = await core.drawRandomCampaignWinner(organizer.id, campaign.id);
    expect(drawResult.ok).toBe(true);
    if (!drawResult.ok) return;

    const expectedHash = createHash("sha256").update("10,20,30").digest("hex");

    expect(drawResult.data.campaignStatus).toBe("CLOSED");
    expect(drawResult.data.winner.number).toBe(20);
    expect(drawResult.data.winner.label).toBe("020");
    expect(drawResult.data.winner.participantName).toBe("Daniel Pago");
    expect(drawResult.data.winner.orderPublicCode).toBe(paid2.data.publicCode);
    expect(drawResult.data.winner.numberWasPaid).toBe(true);
    expect(drawResult.data.winner.drawMethod).toBe("RANDOM");
    expect(drawResult.data.winner.drawnAt).toBe(now.toISOString());
    expect(drawResult.data.winner.warning).toBeNull();
    expect(drawResult.data.winner.audit).toEqual({
      method: "RANDOM",
      drawnAt: now.toISOString(),
      organizerId: organizer.id,
      organizerName: organizer.name,
      numberWasPaid: true,
      numberStatusAtRegistration: "PAID",
      note: null,
      eligiblePaidCount: 3,
      selectedIndex: 1,
      poolHash: expectedHash,
    });
  });

  it("usa crypto.randomInt quando nenhum gerador random customizado é injetado e sorteia somente entre Números Pagos", async () => {
    const { core, organizer, campaign } = await setupTest();

    const paid = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [55, 88],
      participantName: "Fernanda Paga",
      participantWhatsapp: "(11) 94444-3333",
      paymentMethod: "PIX",
    });
    expect(paid.ok).toBe(true);
    if (!paid.ok) return;
    await core.simulatePaymentApproval(paid.data.publicCode);

    // Muitos números reservados para confirmar que nunca cai em um reservado
    await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      participantName: "Reserva Grande",
      participantWhatsapp: "(11) 93333-4444",
      paymentMethod: "CASH",
    });

    const drawResult = await core.drawRandomCampaignWinner(organizer.id, campaign.id);
    expect(drawResult.ok).toBe(true);
    if (!drawResult.ok) return;

    expect([55, 88]).toContain(drawResult.data.winner.number);
    expect(drawResult.data.winner.participantName).toBe("Fernanda Paga");
    expect(drawResult.data.winner.numberWasPaid).toBe(true);
    expect(drawResult.data.winner.audit.eligiblePaidCount).toBe(2);
    expect([0, 1]).toContain(drawResult.data.winner.audit.selectedIndex);
    expect(drawResult.data.winner.audit.poolHash).toBe(
      createHash("sha256").update("55,88").digest("hex"),
    );
  });

  it("expõe o ganhador na página pública sem vazar dados privados, bloqueia novas Reservas quando Encerrada e inclui auditoria no painel do Organizador", async () => {
    const now = new Date("2026-09-15T14:00:00.000Z");
    const { core, organizer, campaign } = await setupTest({
      clock: () => now,
      random: () => 0.25,
    });

    const paid = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [77],
      participantName: "Gabriel Contemplado",
      participantWhatsapp: "(11) 98765-4321",
      participantEmail: "gabriel.sigiloso@exemplo.com",
      paymentMethod: "PIX",
    });
    expect(paid.ok).toBe(true);
    if (!paid.ok) return;
    await core.simulatePaymentApproval(paid.data.publicCode);

    const drawResult = await core.drawRandomCampaignWinner(organizer.id, campaign.id);
    expect(drawResult.ok).toBe(true);
    if (!drawResult.ok) return;

    // 1) Projeção pública mostra o ganhador com privacidade absoluta
    const publicDetail = await core.getPublicCampaignBySlug(campaign.slug);
    expect(publicDetail).not.toBeNull();
    if (!publicDetail) return;

    expect(publicDetail.status).toBe("CLOSED");
    expect(publicDetail.winner).toEqual({
      number: 77,
      label: "077",
      participantName: "Gabriel Contemplado",
      drawMethod: "RANDOM",
      drawnAt: now.toISOString(),
      numberWasPaid: true,
    });

    const serializedPublic = JSON.stringify(publicDetail);
    expect(serializedPublic).not.toContain("987654321");
    expect(serializedPublic).not.toContain("98765-4321");
    expect(serializedPublic).not.toContain("gabriel.sigiloso@exemplo.com");
    expect(serializedPublic).not.toContain(organizer.email);
    expect(serializedPublic).not.toContain(paid.data.publicCode);

    // 2) Campanha Encerrada impede novas seleções, escolha rápida e Reservas
    const previewAttempt = await core.previewSelection({
      campaignSlug: campaign.slug,
      selectedNumbers: [10],
    });
    expect(previewAttempt.ok).toBe(false);
    if (!previewAttempt.ok) expect(previewAttempt.error.code).toBe("CAMPAIGN_NOT_ACTIVE");

    const quickPickAttempt = await core.quickPickNumbers({
      campaignSlug: campaign.slug,
      quantity: 2,
    });
    expect(quickPickAttempt.ok).toBe(false);
    if (!quickPickAttempt.ok) {
      expect(quickPickAttempt.error.code).toBe("CAMPAIGN_NOT_ACTIVE");
    }

    const orderAttempt = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [10],
      participantName: "Tentativa Tardia",
      participantWhatsapp: "(11) 91111-2222",
      paymentMethod: "PIX",
    });
    expect(orderAttempt.ok).toBe(false);
    if (!orderAttempt.ok) expect(orderAttempt.error.code).toBe("CAMPAIGN_NOT_ACTIVE");

    // 3) Painel e listagens do Organizador incluem ganhador e auditoria completa
    const panel = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id);
    expect(panel.ok).toBe(true);
    if (panel.ok) {
      expect(panel.data.campaign.winner?.number).toBe(77);
      expect(panel.data.campaign.winner?.orderPublicCode).toBe(paid.data.publicCode);
      expect(panel.data.campaign.winner?.audit.eligiblePaidCount).toBe(1);
    }

    const orgList = await core.listOrganizerCampaigns(organizer.id);
    expect(orgList.ok).toBe(true);
    if (orgList.ok) {
      expect(orgList.data[0]?.winner?.number).toBe(77);
    }

    const orgDetail = await core.getOrganizerCampaignById(organizer.id, campaign.id);
    expect(orgDetail.ok).toBe(true);
    if (orgDetail.ok) {
      expect(orgDetail.data.winner?.number).toBe(77);
      expect(orgDetail.data.winner?.audit.poolHash).toBe(
        createHash("sha256").update("77").digest("hex"),
      );
    }
  });
});
