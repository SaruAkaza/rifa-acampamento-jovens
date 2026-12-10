import { afterEach, describe, expect, it } from "vitest";
import { createCore } from "../index";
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

describe("Core v0.6.0 — Atribuição de Vendedor ao Pedido e Auto-Cadastro Público", () => {
  it("exige nome e sobrenome no auto-cadastro público, bloqueia duplicidades e permite atribuir vendedor a pedido existente", async () => {
    const { core, organizer } = await setupTest();

    const campRes = await core.createCampaign(organizer.id, {
      title: "Rifa v0.6",
      slug: "rifa-v06",
      subtitle: "Teste vendedores",
      description: "Desc",
      prizeDescription: "Prêmio",
      drawRule: "Regra",
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 1000,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      pixKey: "rifa@igreja.local",
      pixReceiverName: "Igreja",
      pixReceiverCity: "SAO PAULO",
      allowSellerSelfRegistration: true,
      images: [],
    });
    expect(campRes.ok).toBe(true);
    if (!campRes.ok) return;
    const campaign = campRes.data;

    // Auto-cadastro sem sobrenome deve falhar
    const singleName = await core.registerPublicCampaignSeller(campaign.slug, {
      name: "João",
    });
    expect(singleName.ok).toBe(false);
    if (!singleName.ok) {
      expect(singleName.error.code).toBe("INVALID_SELLER_DATA");
    }

    // Auto-cadastro com nome e sobrenome funciona
    const registered = await core.registerPublicCampaignSeller(campaign.slug, {
      name: "  João   Silva  ",
    });
    expect(registered.ok).toBe(true);
    if (!registered.ok) return;
    expect(registered.data.name).toBe("João Silva");
    expect(registered.data.code).toBe("joao-silva");

    // Duplicidade (mesmo nome e sobrenome, com acento/caixa diferente) é bloqueada
    const duplicate = await core.registerPublicCampaignSeller(campaign.slug, {
      name: "joao silva",
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.error.code).toBe("SELLER_CODE_EXISTS");
    }

    // Pedido criado sem ?ref=
    const orderRes = await core.createOrder({
      campaignSlug: campaign.slug,
      numbers: [1, 2, 3],
      participantName: "Maria Oliveira",
      participantWhatsapp: "(11) 98888-7777",
      paymentMethod: "PIX",
    });
    expect(orderRes.ok).toBe(true);
    if (!orderRes.ok) return;

    const panelBefore = await core.getOrganizerCampaignOrdersPanel(
      organizer.id,
      campaign.id,
    );
    expect(panelBefore.ok).toBe(true);
    if (!panelBefore.ok) return;
    const orderItem = panelBefore.data.orders[0];
    expect(orderItem.seller).toBeNull();
    expect(panelBefore.data.sellers).toHaveLength(1);

    // Organizador atribui João Silva ao pedido existente
    const assigned = await core.assignOrderSeller(
      organizer.id,
      orderItem.id,
      registered.data.id,
    );
    expect(assigned.ok).toBe(true);
    if (assigned.ok) {
      expect(assigned.data.seller).toEqual({
        id: registered.data.id,
        name: "João Silva",
        code: "joao-silva",
      });
    }

    // Confirma pagamento e verifica que o ranking contabilizou os 3 números para João Silva
    await core.confirmOrderPaymentManually(organizer.id, orderItem.id);
    const sellersAfter = await core.listCampaignSellers(organizer.id, campaign.id);
    expect(sellersAfter.ok).toBe(true);
    if (sellersAfter.ok) {
      expect(sellersAfter.data[0].paidNumbersCount).toBe(3);
      expect(sellersAfter.data[0].paidOrdersCount).toBe(1);
    }
  });
});
