import { afterEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { createCore } from "../index";
import { createIsolatedTestDb, type IsolatedTestDb } from "./test-db";

const activeDbs: IsolatedTestDb[] = [];

async function setupCoreTest() {
  const db = await createIsolatedTestDb();
  activeDbs.push(db);
  const core = createCore({ prisma: db.prisma });
  return { db, core };
}

async function createOrderFixture(
  prisma: PrismaClient,
  params: {
    campaignId: string;
    publicCode: string;
    participantName: string;
    participantWhatsapp: string;
    participantEmail?: string;
    status: "RESERVED" | "PAID" | "EXPIRED" | "CANCELLED";
    numbers: number[];
    unitPriceCents?: number;
  },
) {
  const unitPrice = params.unitPriceCents ?? 2000;
  return prisma.order.create({
    data: {
      publicCode: params.publicCode,
      campaignId: params.campaignId,
      participantName: params.participantName,
      participantWhatsapp: params.participantWhatsapp,
      participantEmail: params.participantEmail ?? null,
      paymentMethod: "PIX",
      totalCents: params.numbers.length * unitPrice,
      status: params.status,
      expiresAt: new Date(Date.now() + 30 * 60_000),
      paidAt: params.status === "PAID" ? new Date() : null,
      allocations: {
        create: params.numbers.map((number) => ({
          campaignId: params.campaignId,
          number,
        })),
      },
    },
  });
}

afterEach(async () => {
  while (activeDbs.length > 0) {
    const db = activeDbs.pop();
    if (db) {
      await db.cleanup();
    }
  }
});

describe("Core — Fundação, Seed e Vitrine Pública", () => {
  it("cria o Organizador padrão e a Campanha ativa 'Acampamento de Jovens' de forma idempotente", async () => {
    const { core, db } = await setupCoreTest();

    const firstSeed = await core.seedInitialData();
    expect(firstSeed.organizerCreated).toBe(true);
    expect(firstSeed.campaignCreated).toBe(true);
    expect(firstSeed.campaignSlug).toBe("acampamento-de-jovens");

    const campaigns = await core.listActiveCampaigns();
    expect(campaigns).toHaveLength(1);
    expect(campaigns[0]).toMatchObject({
      slug: "acampamento-de-jovens",
      title: "Acampamento de Jovens",
      status: "ACTIVE",
      totalNumbers: 500,
      unitPriceCents: 2000,
      maxNumbersPerOrder: 50,
      counters: {
        total: 500,
        available: 500,
        reserved: 0,
        paid: 0,
      },
    });
    expect(campaigns[0].coverImage?.url).toBe("/images/campanhas/acampamento-capa.svg");

    const secondSeed = await core.seedInitialData();
    expect(secondSeed.organizerCreated).toBe(false);
    expect(secondSeed.campaignCreated).toBe(false);

    const organizerCount = await db.prisma.organizer.count({
      where: { email: firstSeed.organizerEmail },
    });
    expect(organizerCount).toBe(1);

    const campaignsAfterSecondSeed = await core.listActiveCampaigns();
    expect(campaignsAfterSecondSeed).toHaveLength(1);
  });

  it("lista apenas Campanhas ativas com contadores reais e sem expor dados privados", async () => {
    const { core, db } = await setupCoreTest();
    await core.seedInitialData();

    await db.prisma.campaign.create({
      data: {
        slug: "campanha-rascunho",
        title: "Campanha Rascunho",
        subtitle: "Ainda em preparo",
        description: "Descrição rascunho",
        prizeDescription: "Prêmio",
        drawRule: "Regra",
        status: "DRAFT",
        totalNumbers: 100,
        unitPriceCents: 1000,
        pixKey: "segredo-draft@igreja.local",
      },
    });

    await db.prisma.campaign.create({
      data: {
        slug: "campanha-encerrada",
        title: "Campanha Encerrada",
        subtitle: "Já finalizada",
        description: "Descrição encerrada",
        prizeDescription: "Prêmio",
        drawRule: "Regra",
        status: "CLOSED",
        totalNumbers: 100,
        unitPriceCents: 1000,
        pixKey: "segredo-closed@igreja.local",
      },
    });

    const activeCampaign = await db.prisma.campaign.findUniqueOrThrow({
      where: { slug: "acampamento-de-jovens" },
    });

    await db.prisma.order.create({
      data: {
        publicCode: "PED-RES1",
        campaignId: activeCampaign.id,
        participantName: "Lucas Ferreira",
        participantWhatsapp: "11999990001",
        paymentMethod: "PIX",
        totalCents: 4000,
        status: "RESERVED",
        expiresAt: new Date(Date.now() + 30 * 60_000),
        allocations: {
          create: [
            { campaignId: activeCampaign.id, number: 1 },
            { campaignId: activeCampaign.id, number: 2 },
          ],
        },
      },
    });

    await db.prisma.order.create({
      data: {
        publicCode: "PED-PAG1",
        campaignId: activeCampaign.id,
        participantName: "Mariana Silva",
        participantWhatsapp: "11999990002",
        paymentMethod: "PIX",
        totalCents: 2000,
        status: "PAID",
        expiresAt: new Date(Date.now() + 30 * 60_000),
        paidAt: new Date(),
        allocations: {
          create: [{ campaignId: activeCampaign.id, number: 3 }],
        },
      },
    });

    const campaigns = await core.listActiveCampaigns();
    expect(campaigns).toHaveLength(1);
    expect(campaigns[0].slug).toBe("acampamento-de-jovens");
    expect(campaigns[0].counters).toEqual({
      total: 500,
      available: 497,
      reserved: 2,
      paid: 1,
    });
    expect("pixKey" in campaigns[0]).toBe(false);
    expect("pixReceiverName" in campaigns[0]).toBe(false);
    expect("pixReceiverCity" in campaigns[0]).toBe(false);
  });

  it("retorna os detalhes públicos da Campanha com Números formatados, contadores e privacidade garantida", async () => {
    const { core, db } = await setupCoreTest();
    await core.seedInitialData();

    const campaign = await db.prisma.campaign.findUniqueOrThrow({
      where: { slug: "acampamento-de-jovens" },
    });

    await createOrderFixture(db.prisma, {
      campaignId: campaign.id,
      publicCode: "PED-RES2",
      participantName: "João Pedro",
      participantWhatsapp: "11988887777",
      participantEmail: "joao.sigilo@exemplo.com",
      status: "RESERVED",
      numbers: [1, 12],
    });

    await createOrderFixture(db.prisma, {
      campaignId: campaign.id,
      publicCode: "PED-PAG2",
      participantName: "Ana Clara",
      participantWhatsapp: "11977776666",
      participantEmail: "ana.sigilo@exemplo.com",
      status: "PAID",
      numbers: [500],
    });

    await createOrderFixture(db.prisma, {
      campaignId: campaign.id,
      publicCode: "PED-EXP1",
      participantName: "Carlos Expirado",
      participantWhatsapp: "11966665555",
      status: "EXPIRED",
      numbers: [10],
    });

    await createOrderFixture(db.prisma, {
      campaignId: campaign.id,
      publicCode: "PED-CAN1",
      participantName: "Beatriz Cancelada",
      participantWhatsapp: "11955554444",
      status: "CANCELLED",
      numbers: [11],
    });

    const detail = await core.getPublicCampaignBySlug("acampamento-de-jovens");
    expect(detail).not.toBeNull();
    expect(detail?.title).toBe("Acampamento de Jovens");
    expect(detail?.drawRule).toContain("Loteria Federal");
    expect(detail?.images.map((img) => img.sortOrder)).toEqual([0, 1, 2]);
    expect(detail?.counters).toEqual({
      total: 500,
      available: 497,
      reserved: 2,
      paid: 1,
    });
    expect(detail?.numbers).toHaveLength(500);
    expect(detail?.numbers[0]).toEqual({
      number: 1,
      label: "001",
      status: "RESERVED",
      participantName: "João Pedro",
    });
    expect(detail?.numbers[9]).toEqual({
      number: 10,
      label: "010",
      status: "AVAILABLE",
      participantName: null,
    });
    expect(detail?.numbers[10]).toEqual({
      number: 11,
      label: "011",
      status: "AVAILABLE",
      participantName: null,
    });
    expect(detail?.numbers[499]).toEqual({
      number: 500,
      label: "500",
      status: "PAID",
      participantName: "Ana Clara",
    });

    const serialized = JSON.stringify(detail);
    expect(serialized).not.toContain("11988887777");
    expect(serialized).not.toContain("joao.sigilo@exemplo.com");
    expect(serialized).not.toContain("11977776666");
    expect(serialized).not.toContain("ana.sigilo@exemplo.com");
    expect(serialized).not.toContain("acampamento@igreja.local");
  });

  it("formata rótulos com zeros à esquerda para diferentes totais de Números e oculta Campanhas em rascunho ou inexistentes", async () => {
    const { core, db } = await setupCoreTest();

    await db.prisma.campaign.create({
      data: {
        slug: "campanha-milhar",
        title: "Campanha Milhar",
        subtitle: "Mil números",
        description: "Descrição",
        prizeDescription: "Prêmio",
        drawRule: "Regra",
        status: "ACTIVE",
        totalNumbers: 1000,
        unitPriceCents: 1500,
      },
    });

    await db.prisma.campaign.create({
      data: {
        slug: "campanha-pequena",
        title: "Campanha Pequena",
        subtitle: "Cinquenta números",
        description: "Descrição",
        prizeDescription: "Prêmio",
        drawRule: "Regra",
        status: "ACTIVE",
        totalNumbers: 50,
        unitPriceCents: 1000,
      },
    });

    await db.prisma.campaign.create({
      data: {
        slug: "campanha-oculta",
        title: "Campanha Oculta",
        subtitle: "Rascunho",
        description: "Descrição",
        prizeDescription: "Prêmio",
        drawRule: "Regra",
        status: "DRAFT",
        totalNumbers: 50,
        unitPriceCents: 1000,
      },
    });

    const milhar = await core.getPublicCampaignBySlug("campanha-milhar");
    expect(milhar?.numbers[0].label).toBe("0001");
    expect(milhar?.numbers[999].label).toBe("1000");

    const pequena = await core.getPublicCampaignBySlug("campanha-pequena");
    expect(pequena?.numbers[0].label).toBe("01");
    expect(pequena?.numbers[49].label).toBe("50");

    expect(await core.getPublicCampaignBySlug("campanha-oculta")).toBeNull();
    expect(await core.getPublicCampaignBySlug("slug-inexistente")).toBeNull();
  });

  it("calcula resumo de seleção manual e valida limite por Pedido, disponibilidade e existência da Campanha", async () => {
    const { core, db } = await setupCoreTest();
    await core.seedInitialData();

    const campaign = await db.prisma.campaign.findUniqueOrThrow({
      where: { slug: "acampamento-de-jovens" },
    });

    await createOrderFixture(db.prisma, {
      campaignId: campaign.id,
      publicCode: "PED-OCC1",
      participantName: "Marcos Paulo",
      participantWhatsapp: "11944443333",
      status: "RESERVED",
      numbers: [15],
    });

    const valid = await core.previewSelection({
      campaignSlug: "acampamento-de-jovens",
      selectedNumbers: [25, 3, 25, 100],
    });
    expect(valid).toEqual({
      ok: true,
      data: {
        campaignId: campaign.id,
        campaignSlug: "acampamento-de-jovens",
        unitPriceCents: 2000,
        maxNumbersPerOrder: 50,
        quantity: 3,
        regularTotalCents: 6000,
        discountCents: 0,
        totalCents: 6000,
        selectedNumbers: [
          { number: 3, label: "003" },
          { number: 25, label: "025" },
          { number: 100, label: "100" },
        ],
      },
    });

    const unavailable = await core.previewSelection({
      campaignSlug: "acampamento-de-jovens",
      selectedNumbers: [3, 15, 20],
    });
    expect(unavailable.ok).toBe(false);
    if (!unavailable.ok) {
      expect(unavailable.error.code).toBe("NUMBERS_UNAVAILABLE");
      expect(unavailable.error.unavailableNumbers).toEqual([15]);
    }

    const overLimitNumbers = Array.from({ length: 51 }, (_, index) => index + 20);
    const overLimit = await core.previewSelection({
      campaignSlug: "acampamento-de-jovens",
      selectedNumbers: overLimitNumbers,
    });
    expect(overLimit.ok).toBe(false);
    if (!overLimit.ok) {
      expect(overLimit.error.code).toBe("ORDER_LIMIT_EXCEEDED");
    }

    const invalid = await core.previewSelection({
      campaignSlug: "acampamento-de-jovens",
      selectedNumbers: [0, 501],
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error.code).toBe("INVALID_NUMBERS");
    }

    await db.prisma.campaign.create({
      data: {
        slug: "campanha-encerrada-preview",
        title: "Encerrada",
        subtitle: "Encerrada",
        description: "Descrição",
        prizeDescription: "Prêmio",
        drawRule: "Regra",
        status: "CLOSED",
        totalNumbers: 20,
        unitPriceCents: 1000,
      },
    });

    const closed = await core.previewSelection({
      campaignSlug: "campanha-encerrada-preview",
      selectedNumbers: [1],
    });
    expect(closed.ok).toBe(false);
    if (!closed.ok) {
      expect(closed.error.code).toBe("CAMPAIGN_NOT_ACTIVE");
    }

    const missing = await core.previewSelection({
      campaignSlug: "nao-existe",
      selectedNumbers: [1],
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error.code).toBe("CAMPAIGN_NOT_FOUND");
    }
  });

  it("executa Escolha rápida apenas entre Números disponíveis e respeita o limite máximo por Pedido", async () => {
    const { db } = await setupCoreTest();
    const coreDeterministic = createCore({
      prisma: db.prisma,
      random: () => 0,
    });

    const small = await db.prisma.campaign.create({
      data: {
        slug: "campanha-quick-pick",
        title: "Campanha Teste Escolha Rápida",
        subtitle: "Teste",
        description: "Descrição",
        prizeDescription: "Prêmio",
        drawRule: "Regra",
        status: "ACTIVE",
        totalNumbers: 10,
        unitPriceCents: 1500,
        maxNumbersPerOrder: 5,
      },
    });

    await createOrderFixture(db.prisma, {
      campaignId: small.id,
      publicCode: "PED-QP1",
      participantName: "Pedro",
      participantWhatsapp: "11911112222",
      status: "RESERVED",
      numbers: [1, 2],
      unitPriceCents: 1500,
    });

    await createOrderFixture(db.prisma, {
      campaignId: small.id,
      publicCode: "PED-QP2",
      participantName: "Julia",
      participantWhatsapp: "11922223333",
      status: "PAID",
      numbers: [4],
      unitPriceCents: 1500,
    });

    // Disponíveis: 3, 5, 6, 7, 8, 9, 10. Já selecionado: 3.
    // Com random = 0 (no Fisher-Yates invertido ou swap-from-start), deve sortear 2 distintos sem repetir 1, 2, 3 ou 4.
    const picked = await coreDeterministic.quickPickNumbers({
      campaignSlug: "campanha-quick-pick",
      quantity: 2,
      alreadySelectedNumbers: [3],
    });

    expect(picked.ok).toBe(true);
    if (picked.ok) {
      expect(picked.data.pickedNumbers).toHaveLength(2);
      const pickedNums = picked.data.pickedNumbers.map((item) => item.number);
      expect(new Set(pickedNums).size).toBe(2);
      for (const n of pickedNums) {
        expect([5, 6, 7, 8, 9, 10]).toContain(n);
      }
      expect(picked.data.quantity).toBe(3);
      expect(picked.data.totalCents).toBe(4500);
      expect(picked.data.selectedNumbers.map((item) => item.number)).toContain(3);
    }

    // Seleção prévia que acabou de ficar ocupada deve ser sinalizada explicitamente
    const conflict = await coreDeterministic.quickPickNumbers({
      campaignSlug: "campanha-quick-pick",
      quantity: 1,
      alreadySelectedNumbers: [1, 3],
    });
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) {
      expect(conflict.error.code).toBe("NUMBERS_UNAVAILABLE");
      expect(conflict.error.unavailableNumbers).toEqual([1]);
    }

    // Limite máximo por Pedido: já tem 3, pedir mais 3 (3 + 3 = 6 > 5) deve falhar
    const overLimit = await coreDeterministic.quickPickNumbers({
      campaignSlug: "campanha-quick-pick",
      quantity: 3,
      alreadySelectedNumbers: [3, 5, 6],
    });
    expect(overLimit.ok).toBe(false);
    if (!overLimit.ok) {
      expect(overLimit.error.code).toBe("ORDER_LIMIT_EXCEEDED");
    }

    // Quantidade inválida
    const invalidQty = await coreDeterministic.quickPickNumbers({
      campaignSlug: "campanha-quick-pick",
      quantity: 0,
    });
    expect(invalidQty.ok).toBe(false);
    if (!invalidQty.ok) {
      expect(invalidQty.error.code).toBe("INVALID_QUANTITY");
    }

    // Disponibilidade insuficiente (restam 6 livres além do [3], mas limite = 5; vamos testar uma campanha com max=10 e 3 disponíveis)
    await db.prisma.campaign.create({
      data: {
        slug: "campanha-quase-esgotada",
        title: "Quase esgotada",
        subtitle: "Teste",
        description: "Descrição",
        prizeDescription: "Prêmio",
        drawRule: "Regra",
        status: "ACTIVE",
        totalNumbers: 3,
        unitPriceCents: 1000,
        maxNumbersPerOrder: 10,
      },
    });
    const insufficient = await coreDeterministic.quickPickNumbers({
      campaignSlug: "campanha-quase-esgotada",
      quantity: 3,
      alreadySelectedNumbers: [1],
    });
    expect(insufficient.ok).toBe(false);
    if (!insufficient.ok) {
      expect(insufficient.error.code).toBe("INSUFFICIENT_AVAILABLE_NUMBERS");
    }
  });
});
