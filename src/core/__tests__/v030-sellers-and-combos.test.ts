import { afterEach, describe, expect, it } from "vitest";
import { calculateComboPricing, createCore } from "../index";
import { DEFAULT_ORGANIZER } from "../seed";
import { createIsolatedTestDb, type IsolatedTestDb } from "./test-db";

const activeDbs: IsolatedTestDb[] = [];

async function setupTest() {
  const db = await createIsolatedTestDb();
  activeDbs.push(db);
  const core = createCore({ prisma: db.prisma });
  await core.seedInitialData();

  const login = await core.authenticateOrganizer({
    email: DEFAULT_ORGANIZER.email,
    password: DEFAULT_ORGANIZER.passwordPlain,
  });
  if (!login.ok) {
    throw new Error("Falha ao autenticar organizador");
  }

  return { db, core, organizer: login.data };
}

afterEach(async () => {
  while (activeDbs.length > 0) {
    const db = activeDbs.pop();
    if (db) {
      await db.cleanup();
    }
  }
});

describe("Core v0.3.0 — Combos Progressivos e Vendedores (?ref=)", () => {
  it("calcula o melhor preço combinando combos e números avulsos", () => {
    const combos = [
      { quantity: 5, totalPriceCents: 8000 },
      { quantity: 10, totalPriceCents: 15000 },
    ];

    expect(calculateComboPricing(3, 2000, combos)).toEqual({
      regularTotalCents: 6000,
      discountCents: 0,
      totalCents: 6000,
    });
    expect(calculateComboPricing(5, 2000, combos)).toEqual({
      regularTotalCents: 10000,
      discountCents: 2000,
      totalCents: 8000,
    });
    expect(calculateComboPricing(7, 2000, combos)).toEqual({
      regularTotalCents: 14000,
      discountCents: 2000,
      totalCents: 12000,
    });
    expect(calculateComboPricing(10, 2000, combos)).toEqual({
      regularTotalCents: 20000,
      discountCents: 5000,
      totalCents: 15000,
    });
  });

  it("aplica combos no preview/pedido e contabiliza ranking de vendedores apenas para pedidos pagos", async () => {
    const { core, organizer } = await setupTest();

    const createdCampaign = await core.createCampaign(organizer.id, {
      title: "Rifa Jovens v0.3",
      slug: "rifa-jovens-v03",
      subtitle: "Com combos e vendedores",
      description: "Descrição",
      prizeDescription: "Prêmio",
      drawRule: "Loteria Federal",
      status: "ACTIVE",
      totalNumbers: 100,
      unitPriceCents: 2000,
      maxNumbersPerOrder: 20,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "jovens@igreja.local",
      pixReceiverName: "Igreja Jovem",
      pixReceiverCity: "SAO PAULO",
      showSellerRanking: true,
      combos: [
        { quantity: 5, totalPriceCents: 8000 },
        { quantity: 10, totalPriceCents: 15000 },
      ],
      images: [],
    });
    expect(createdCampaign.ok).toBe(true);
    if (!createdCampaign.ok) return;
    const campaign = createdCampaign.data;

    // Cadastra dois vendedores
    const sellerJoao = await core.createCampaignSeller(organizer.id, campaign.id, {
      name: "João Silva",
    });
    expect(sellerJoao.ok).toBe(true);
    if (!sellerJoao.ok) return;
    expect(sellerJoao.data.code).toBe("joao-silva");

    const sellerMaria = await core.createCampaignSeller(organizer.id, campaign.id, {
      name: "Maria Clara",
      code: "maria",
    });
    expect(sellerMaria.ok).toBe(true);
    if (!sellerMaria.ok) return;

    // Preview com 5 números aplica combo de R$ 80,00
    const preview = await core.previewSelection({
      campaignSlug: campaign.slug,
      selectedNumbers: [1, 2, 3, 4, 5],
    });
    expect(preview.ok).toBe(true);
    if (preview.ok) {
      expect(preview.data.regularTotalCents).toBe(10000);
      expect(preview.data.discountCents).toBe(2000);
      expect(preview.data.totalCents).toBe(8000);
    }

    // Pedido 1 (João, 5 números -> R$ 80,00) e confirmado como PAGO
    const orderJoao = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [1, 2, 3, 4, 5],
      participantName: "Carlos Eduardo",
      participantWhatsapp: "(11) 99999-1111",
      paymentMethod: "PIX",
      sellerCode: "joao-silva",
    });
    expect(orderJoao.ok).toBe(true);
    if (!orderJoao.ok) return;
    expect(orderJoao.data.totalCents).toBe(8000);

    const simPay = await core.simulatePaymentApproval(orderJoao.data.publicCode);
    expect(simPay.ok).toBe(true);

    // Pedido 2 (Maria, 2 números -> R$ 40,00), ainda RESERVADO (não entra no ranking pago)
    const orderMaria = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [6, 7],
      participantName: "Ana Beatriz",
      participantWhatsapp: "(11) 99999-2222",
      paymentMethod: "PIX",
      sellerCode: "maria",
    });
    expect(orderMaria.ok).toBe(true);

    // Ranking do organizador
    const sellersList = await core.listCampaignSellers(organizer.id, campaign.id);
    expect(sellersList.ok).toBe(true);
    if (sellersList.ok) {
      expect(sellersList.data[0].code).toBe("joao-silva");
      expect(sellersList.data[0].paidNumbersCount).toBe(5);
      expect(sellersList.data[0].paidRevenueCents).toBe(8000);
      expect(sellersList.data[1].code).toBe("maria");
      expect(sellersList.data[1].paidNumbersCount).toBe(0);
    }

    // Ranking público (showSellerRanking = true)
    const publicDetail = await core.getPublicCampaignBySlug(campaign.slug);
    expect(publicDetail).not.toBeNull();
    if (publicDetail) {
      expect(publicDetail.combos).toHaveLength(2);
      expect(publicDetail.sellerRanking).toEqual([
        { name: "João Silva", code: "joao-silva", paidNumbersCount: 5 },
      ]);
    }
  });
});
