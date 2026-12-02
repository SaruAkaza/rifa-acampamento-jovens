import { afterEach, describe, expect, it } from "vitest";
import { createCore, createSimulatedPixGateway } from "../index";
import type { CoreDependencies } from "../types";
import { createIsolatedTestDb, type IsolatedTestDb } from "./test-db";

const activeDbs: IsolatedTestDb[] = [];

async function setupTest(options?: Omit<CoreDependencies, "prisma">) {
  const db = await createIsolatedTestDb();
  activeDbs.push(db);
  const core = createCore({ prisma: db.prisma, ...options });
  const seed = await core.seedInitialData();
  const organizer = await db.prisma.organizer.findUniqueOrThrow({
    where: { email: seed.organizerEmail },
  });
  return { db, core, organizer };
}

afterEach(async () => {
  while (activeDbs.length > 0) {
    const db = activeDbs.pop();
    if (db) {
      await db.cleanup();
    }
  }
});

describe("Core — Dashboard Gerencial e Financeiro do Organizador", () => {
  it("exige Organizador autenticado, valida Campanha inexistente e retorna estrutura vazia coerente", async () => {
    const { core, organizer } = await setupTest();

    const unauthorized = await core.getOrganizerDashboard("organizador-inexistente");
    expect(unauthorized.ok).toBe(false);
    if (!unauthorized.ok) {
      expect(unauthorized.error.code).toBe("UNAUTHORIZED");
    }

    const notFound = await core.getOrganizerDashboard(organizer.id, {
      campaignId: "campanha-inexistente",
    });
    expect(notFound.ok).toBe(false);
    if (!notFound.ok) {
      expect(notFound.error.code).toBe("CAMPAIGN_NOT_FOUND");
    }

    const emptyDashboard = await core.getOrganizerDashboard(organizer.id);
    expect(emptyDashboard.ok).toBe(true);
    if (!emptyDashboard.ok) return;

    expect(emptyDashboard.data.selectedCampaignId).toBeNull();
    expect(emptyDashboard.data.campaigns).toHaveLength(1);
    expect(emptyDashboard.data.kpis).toEqual({
      confirmedGrossCents: 0,
      confirmedNetCents: 0,
      confirmedCardFeeCents: 0,
      pendingReservedCents: 0,
      pendingReservedOrdersCount: 0,
      paidOrdersCount: 0,
      expiredOrdersCount: 0,
      cancelledOrdersCount: 0,
      paidNumbersCount: 0,
      reservedNumbersCount: 0,
      totalNumbersCapacity: 500,
      averageTicketCents: 0,
      conversionRatePercent: null,
      goalCents: null,
      goalAchievedCents: 0,
      goalProgressPercent: null,
      uniqueSupportersCount: 0,
    });
    expect(emptyDashboard.data.dailySeries).toEqual([]);
    expect(emptyDashboard.data.topSupporters).toEqual([]);
    expect(emptyDashboard.data.paidOrders).toEqual([]);
    expect(emptyDashboard.data.paymentMethods).toEqual([
      {
        method: "PIX",
        ordersCount: 0,
        numbersCount: 0,
        totalCents: 0,
        netCents: 0,
        cardFeeCents: 0,
        sharePercent: 0,
      },
      {
        method: "CARD",
        ordersCount: 0,
        numbersCount: 0,
        totalCents: 0,
        netCents: 0,
        cardFeeCents: 0,
        sharePercent: 0,
      },
      {
        method: "CASH",
        ordersCount: 0,
        numbersCount: 0,
        totalCents: 0,
        netCents: 0,
        cardFeeCents: 0,
        sharePercent: 0,
      },
    ]);
  });

  it("reconcilia Reservas expiradas e calcula KPIs financeiros, taxa de cartão separada, meta e taxa de conversão", async () => {
    let now = new Date("2026-09-01T15:00:00.000Z");
    let seed = 0;
    const { core, organizer } = await setupTest({
      clock: () => now,
      pixGateway: createSimulatedPixGateway(),
      random: () => {
        seed = (seed + 0.173) % 1;
        return seed;
      },
    });

    const campaignResult = await core.createCampaign(organizer.id, {
      title: "Acampamento Verão",
      slug: "acampamento-verao",
      subtitle: "Meta de arrecadação",
      description: "Descrição",
      prizeDescription: "Prêmio",
      drawRule: "Loteria Federal",
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 2000, // R$ 20,00
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      acceptsCard: true,
      cardFeeBasisPoints: 500, // 5%
      cardMaxInstallments: 6,
      goalCents: 10000, // R$ 100,00
      pixKey: "igreja@pix.local",
      pixReceiverName: "Igreja Jovens",
      pixReceiverCity: "SAO PAULO",
      automaticPixProvider: "MERCADO_PAGO",
      automaticPixAccessToken: "APP_USR-TOKEN-TEST",
      images: [],
    });
    expect(campaignResult.ok).toBe(true);
    if (!campaignResult.ok) return;
    const campaign = campaignResult.data;

    // Pedido 1 (PAID - CARD): 2 Números -> subtotal 4000, taxa 5% = 200, total = 4200
    const cardOrder = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [1, 2],
      participantName: "Ana Paula",
      participantWhatsapp: "11999990001",
      paymentMethod: "CARD",
    });
    expect(cardOrder.ok).toBe(true);
    if (!cardOrder.ok) return;
    const paidCard = await core.simulatePaymentApproval(cardOrder.data.publicCode);
    expect(paidCard.ok).toBe(true);

    // Pedido 2 (PAID - PIX): 1 Número -> subtotal 2000, taxa 0, total = 2000
    const pixOrder = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [3],
      participantName: "Bruno Silva",
      participantWhatsapp: "11999990002",
      paymentMethod: "PIX",
    });
    expect(pixOrder.ok).toBe(true);
    if (!pixOrder.ok) return;
    const paidPix = await core.simulatePaymentApproval(pixOrder.data.publicCode);
    expect(paidPix.ok).toBe(true);

    // Pedido 3 (EXPIRED): criado às 15:00, expira às 15:30 -> será reconciliado às 15:40
    const expiringOrder = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [4, 5],
      participantName: "Carla Dias",
      participantWhatsapp: "11999990003",
      paymentMethod: "PIX",
    });
    expect(expiringOrder.ok).toBe(true);

    // Pedido 4 (CANCELLED): cancelado manualmente
    const cancellingOrder = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [6],
      participantName: "Daniel Souza",
      participantWhatsapp: "11999990004",
      paymentMethod: "CASH",
    });
    expect(cancellingOrder.ok).toBe(true);
    if (!cancellingOrder.ok) return;
    const panelRes = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id);
    expect(panelRes.ok).toBe(true);
    if (!panelRes.ok) return;
    const cancelTarget = panelRes.data.orders.find(
      (o) => o.publicCode === cancellingOrder.data.publicCode,
    );
    expect(cancelTarget).toBeDefined();
    if (!cancelTarget) return;
    await core.cancelOrderReservation(organizer.id, cancelTarget.id);

    // Avança para 15:35 e cria Pedido 5 (RESERVED ativo, expira 16:05)
    now = new Date("2026-09-01T15:35:00.000Z");
    const activeReservation = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [7, 8],
      participantName: "Elena Costa",
      participantWhatsapp: "11999990005",
      paymentMethod: "CASH",
    });
    expect(activeReservation.ok).toBe(true);

    const dashboardRes = await core.getOrganizerDashboard(organizer.id, {
      campaignId: campaign.id,
    });
    expect(dashboardRes.ok).toBe(true);
    if (!dashboardRes.ok) return;

    // 2 pagos (4200 + 2000 = 6200 bruto, 200 taxa, 6000 líquido)
    // 1 expirado, 1 cancelado, 1 reserva ativa (4000)
    // Conversão = 2 / (2 + 1 + 1) = 50%
    // Meta = 10000, líquido = 6000 -> 60%
    // Ticket médio líquido = 6000 / 2 = 3000
    expect(dashboardRes.data.selectedCampaignId).toBe(campaign.id);
    expect(dashboardRes.data.kpis).toEqual({
      confirmedGrossCents: 6200,
      confirmedNetCents: 6000,
      confirmedCardFeeCents: 200,
      pendingReservedCents: 4000,
      pendingReservedOrdersCount: 1,
      paidOrdersCount: 2,
      expiredOrdersCount: 1,
      cancelledOrdersCount: 1,
      paidNumbersCount: 3,
      reservedNumbersCount: 2,
      totalNumbersCapacity: 50,
      averageTicketCents: 3000,
      conversionRatePercent: 50,
      goalCents: 10000,
      goalAchievedCents: 6000,
      goalProgressPercent: 60,
      uniqueSupportersCount: 2,
    });
  });

  it("agrupa série diária no fuso de Brasília e detalha meios de pagamento Pix, Cartão e Dinheiro", async () => {
    let now = new Date("2026-05-10T01:30:00.000Z"); // 09/05 22:30 BRT
    let seed = 0;
    const { core, organizer } = await setupTest({
      clock: () => now,
      pixGateway: createSimulatedPixGateway(),
      random: () => {
        seed = (seed + 0.191) % 1;
        return seed;
      },
    });

    const campaignResult = await core.createCampaign(organizer.id, {
      title: "Acampamento Outono",
      slug: "acampamento-outono",
      subtitle: "Série diária",
      description: "Descrição",
      prizeDescription: "Prêmio",
      drawRule: "Loteria Federal",
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 1000, // R$ 10,00
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      acceptsCard: true,
      cardFeeBasisPoints: 1000, // 10%
      cardMaxInstallments: 4,
      goalCents: null,
      pixKey: "igreja@pix.local",
      pixReceiverName: "Igreja Jovens",
      pixReceiverCity: "SAO PAULO",
      automaticPixProvider: "MERCADO_PAGO",
      automaticPixAccessToken: "APP_USR-TOKEN-TEST",
      images: [],
    });
    expect(campaignResult.ok).toBe(true);
    if (!campaignResult.ok) return;
    const campaign = campaignResult.data;

    // 09/05 22:30 BRT -> Pix R$ 20,00 (2 números)
    const o1 = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [1, 2],
      participantName: "Marcos Lima",
      participantWhatsapp: "11977771111",
      paymentMethod: "PIX",
    });
    expect(o1.ok).toBe(true);
    if (!o1.ok) return;
    await core.simulatePaymentApproval(o1.data.publicCode);

    // 10/05 12:00 BRT (15:00Z) -> Cartão R$ 30,00 + 10% taxa = R$ 33,00 (3 números)
    now = new Date("2026-05-10T15:00:00.000Z");
    const o2 = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [3, 4, 5],
      participantName: "Julia Alves",
      participantWhatsapp: "11977772222",
      paymentMethod: "CARD",
    });
    expect(o2.ok).toBe(true);
    if (!o2.ok) return;
    await core.simulatePaymentApproval(o2.data.publicCode);

    // 10/05 18:00 BRT (21:00Z) -> Dinheiro R$ 50,00 (5 números) confirmado manualmente
    now = new Date("2026-05-10T21:00:00.000Z");
    const o3 = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [6, 7, 8, 9, 10],
      participantName: "Rafael Nunes",
      participantWhatsapp: "11977773333",
      paymentMethod: "CASH",
    });
    expect(o3.ok).toBe(true);
    if (!o3.ok) return;
    const panel = await core.getOrganizerCampaignOrdersPanel(organizer.id, campaign.id);
    expect(panel.ok).toBe(true);
    if (!panel.ok) return;
    const cashOrder = panel.data.orders.find(
      (item) => item.publicCode === o3.data.publicCode,
    );
    expect(cashOrder).toBeDefined();
    if (!cashOrder) return;
    await core.confirmOrderPaymentManually(organizer.id, cashOrder.id);

    const dashboardRes = await core.getOrganizerDashboard(organizer.id, {
      campaignId: campaign.id,
    });
    expect(dashboardRes.ok).toBe(true);
    if (!dashboardRes.ok) return;

    expect(dashboardRes.data.dailySeries).toEqual([
      {
        date: "2026-05-09",
        label: "09/05",
        revenueCents: 2000,
        netRevenueCents: 2000,
        cardFeeCents: 0,
        ordersCount: 1,
        numbersCount: 2,
      },
      {
        date: "2026-05-10",
        label: "10/05",
        revenueCents: 8300,
        netRevenueCents: 8000,
        cardFeeCents: 300,
        ordersCount: 2,
        numbersCount: 8,
      },
    ]);

    // Total líquido: 2000 + 3000 + 5000 = 10000 (reconcilia com confirmedNetCents e gráfico)
    // Pix: 2000 / 10000 = 20% | Cartão: 3000 / 10000 = 30% | Dinheiro: 5000 / 10000 = 50%
    expect(dashboardRes.data.paymentMethods).toEqual([
      {
        method: "PIX",
        ordersCount: 1,
        numbersCount: 2,
        totalCents: 2000,
        netCents: 2000,
        cardFeeCents: 0,
        sharePercent: 20,
      },
      {
        method: "CARD",
        ordersCount: 1,
        numbersCount: 3,
        totalCents: 3300,
        netCents: 3000,
        cardFeeCents: 300,
        sharePercent: 30,
      },
      {
        method: "CASH",
        ordersCount: 1,
        numbersCount: 5,
        totalCents: 5000,
        netCents: 5000,
        cardFeeCents: 0,
        sharePercent: 50,
      },
    ]);

    // Filtro por período em Brasília (apenas 09/05)
    const onlyDay9 = await core.getOrganizerDashboard(organizer.id, {
      campaignId: campaign.id,
      dateFrom: "2026-05-09",
      dateTo: "2026-05-09",
    });
    expect(onlyDay9.ok).toBe(true);
    if (!onlyDay9.ok) return;
    expect(onlyDay9.data.kpis.confirmedNetCents).toBe(2000);
    expect(onlyDay9.data.kpis.paidOrdersCount).toBe(1);
    expect(onlyDay9.data.dailySeries).toHaveLength(1);
    expect(onlyDay9.data.dailySeries[0]?.date).toBe("2026-05-09");
  });

  it("consolida ranking por Participante, pesquisa Participantes pagos sem distorcer KPIs e isola escopo global vs. Campanha", async () => {
    let now = new Date("2026-06-01T14:00:00.000Z");
    let seed = 0;
    const { core, organizer } = await setupTest({
      clock: () => now,
      random: () => {
        seed = (seed + 0.211) % 1;
        return seed;
      },
    });

    const campA = await core.createCampaign(organizer.id, {
      title: "Campanha Alfa",
      slug: "campanha-alfa",
      subtitle: "Alfa",
      description: "Desc",
      prizeDescription: "Prêmio",
      drawRule: "Loteria",
      status: "ACTIVE",
      totalNumbers: 20,
      unitPriceCents: 1500, // R$ 15,00
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      goalCents: 6000,
      pixKey: "alfa@pix.local",
      pixReceiverName: "Igreja",
      pixReceiverCity: "SAO PAULO",
      images: [],
    });
    expect(campA.ok).toBe(true);
    if (!campA.ok) return;

    const campB = await core.createCampaign(organizer.id, {
      title: "Campanha Beta",
      slug: "campanha-beta",
      subtitle: "Beta",
      description: "Desc",
      prizeDescription: "Prêmio",
      drawRule: "Loteria",
      status: "ACTIVE",
      totalNumbers: 30,
      unitPriceCents: 2500, // R$ 25,00
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      goalCents: 10000,
      pixKey: "beta@pix.local",
      pixReceiverName: "Igreja",
      pixReceiverCity: "SAO PAULO",
      images: [],
    });
    expect(campB.ok).toBe(true);
    if (!campB.ok) return;

    // João comprou na Alfa (2 números = 3000) às 14:00
    const j1 = await core.createOrder({
      campaignSlug: "campanha-alfa",
      numbers: [1, 2],
      participantName: "João Pedro",
      participantWhatsapp: "(11) 96666-1111",
      paymentMethod: "PIX",
    });
    expect(j1.ok).toBe(true);
    if (!j1.ok) return;
    await core.simulatePaymentApproval(j1.data.publicCode);

    // João comprou na Beta (2 números = 5000) às 15:00 com nome atualizado
    now = new Date("2026-06-01T15:00:00.000Z");
    const j2 = await core.createOrder({
      campaignSlug: "campanha-beta",
      numbers: [5, 6],
      participantName: "João Pedro Silva",
      participantWhatsapp: "5511966661111",
      paymentMethod: "CASH",
    });
    expect(j2.ok).toBe(true);
    if (!j2.ok) return;
    await core.simulatePaymentApproval(j2.data.publicCode);

    // Maria comprou na Alfa (3 números = 4500) às 16:00
    now = new Date("2026-06-01T16:00:00.000Z");
    const m1 = await core.createOrder({
      campaignSlug: "campanha-alfa",
      numbers: [10, 11, 12],
      participantName: "Maria Clara",
      participantWhatsapp: "11966662222",
      paymentMethod: "PIX",
    });
    expect(m1.ok).toBe(true);
    if (!m1.ok) return;
    await core.simulatePaymentApproval(m1.data.publicCode);

    // Escopo global: João (8000, 4 números, 2 campanhas) > Maria (4500, 3 números, 1 campanha)
    // Meta global = 6000 + 10000 = 16000; líquido = 12500 -> 78.1%
    const globalRes = await core.getOrganizerDashboard(organizer.id);
    expect(globalRes.ok).toBe(true);
    if (!globalRes.ok) return;

    expect(globalRes.data.selectedCampaignId).toBeNull();
    expect(globalRes.data.kpis.confirmedGrossCents).toBe(12500);
    expect(globalRes.data.kpis.goalCents).toBe(16000);
    expect(globalRes.data.kpis.goalProgressPercent).toBe(78.1);
    expect(globalRes.data.kpis.uniqueSupportersCount).toBe(2);
    expect(globalRes.data.topSupporters).toEqual([
      {
        participantWhatsapp: "11966661111",
        participantName: "João Pedro Silva",
        ordersCount: 2,
        numbersCount: 4,
        totalPaidCents: 8000,
        netPaidCents: 8000,
        campaignsCount: 2,
        lastPaidAt: "2026-06-01T15:00:00.000Z",
      },
      {
        participantWhatsapp: "11966662222",
        participantName: "Maria Clara",
        ordersCount: 1,
        numbersCount: 3,
        totalPaidCents: 4500,
        netPaidCents: 4500,
        campaignsCount: 1,
        lastPaidAt: "2026-06-01T16:00:00.000Z",
      },
    ]);
    // paidOrders ordenados do mais recente para o mais antigo
    expect(globalRes.data.paidOrders.map((o) => o.publicCode)).toEqual([
      m1.data.publicCode,
      j2.data.publicCode,
      j1.data.publicCode,
    ]);

    // Pesquisa por "joao" (sem acento) filtra apenas paidOrders e preserva KPIs e ranking globais
    const searchNameRes = await core.getOrganizerDashboard(organizer.id, {
      search: "joao",
    });
    expect(searchNameRes.ok).toBe(true);
    if (!searchNameRes.ok) return;
    expect(searchNameRes.data.paidOrders.map((o) => o.publicCode)).toEqual([
      j2.data.publicCode,
      j1.data.publicCode,
    ]);
    expect(searchNameRes.data.kpis.confirmedGrossCents).toBe(12500);
    expect(searchNameRes.data.topSupporters).toHaveLength(2);

    // Pesquisa por número "11" encontra o pedido da Maria
    const searchNumberRes = await core.getOrganizerDashboard(organizer.id, {
      search: "11",
    });
    expect(searchNumberRes.ok).toBe(true);
    if (!searchNumberRes.ok) return;
    expect(searchNumberRes.data.paidOrders.map((o) => o.publicCode)).toEqual([
      m1.data.publicCode,
    ]);

    // Pesquisa por WhatsApp com prefixo 55 encontra João
    const searchWhatsappRes = await core.getOrganizerDashboard(organizer.id, {
      search: "5511966661111",
    });
    expect(searchWhatsappRes.ok).toBe(true);
    if (!searchWhatsappRes.ok) return;
    expect(searchWhatsappRes.data.paidOrders).toHaveLength(2);

    // Filtro por Campanha Alfa isola indicadores, meta, ranking e Participantes
    const alfaRes = await core.getOrganizerDashboard(organizer.id, {
      campaignId: campA.data.id,
    });
    expect(alfaRes.ok).toBe(true);
    if (!alfaRes.ok) return;
    expect(alfaRes.data.kpis.confirmedGrossCents).toBe(7500);
    expect(alfaRes.data.kpis.goalCents).toBe(6000);
    expect(alfaRes.data.kpis.goalAchievedCents).toBe(7500);
    expect(alfaRes.data.kpis.goalProgressPercent).toBe(125);
    expect(alfaRes.data.kpis.totalNumbersCapacity).toBe(20);
    expect(alfaRes.data.topSupporters[0]?.participantWhatsapp).toBe("11966662222");
    expect(alfaRes.data.paidOrders.map((o) => o.publicCode)).toEqual([
      m1.data.publicCode,
      j1.data.publicCode,
    ]);

    // Pedido pago na Campanha padrão (que não tem meta) não infla o progresso da meta global
    const seededCampaign = globalRes.data.campaigns.find(
      (c) => c.slug === "acampamento-de-jovens",
    );
    expect(seededCampaign).toBeDefined();
    if (!seededCampaign) return;
    const goallessOrder = await core.createOrder({
      campaignSlug: seededCampaign.slug,
      numbers: [1, 2],
      participantName: "Pedro Lucas",
      participantWhatsapp: "11955551111",
      paymentMethod: "PIX",
    });
    expect(goallessOrder.ok).toBe(true);
    if (!goallessOrder.ok) return;
    await core.simulatePaymentApproval(goallessOrder.data.publicCode);

    const globalAfterGoalless = await core.getOrganizerDashboard(organizer.id);
    expect(globalAfterGoalless.ok).toBe(true);
    if (!globalAfterGoalless.ok) return;
    expect(globalAfterGoalless.data.kpis.confirmedNetCents).toBe(16500);
    expect(globalAfterGoalless.data.kpis.goalCents).toBe(16000);
    expect(globalAfterGoalless.data.kpis.goalAchievedCents).toBe(12500);
    expect(globalAfterGoalless.data.kpis.goalProgressPercent).toBe(78.1);
  });
});
