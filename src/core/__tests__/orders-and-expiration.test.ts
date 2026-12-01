import { afterEach, describe, expect, it } from "vitest";
import { createCore } from "../index";
import { createIsolatedTestDb, type IsolatedTestDb } from "./test-db";

const activeDbs: IsolatedTestDb[] = [];

async function setupOrderTest(options?: {
  clock?: () => Date;
  random?: () => number;
}) {
  const db = await createIsolatedTestDb();
  activeDbs.push(db);
  const core = createCore({
    prisma: db.prisma,
    clock: options?.clock,
    random: options?.random,
  });
  return { db, core };
}

afterEach(async () => {
  while (activeDbs.length > 0) {
    const db = activeDbs.pop();
    if (db) {
      await db.cleanup();
    }
  }
});

describe("Core — Pedidos, Reserva Atômica, Pix Estático e Expiração", () => {
  it("cria Pedido via Pix Estático com BR Code oficial (CRC16 e valor exato), QR Code e privacidade na grade pública", async () => {
    const fixedNow = new Date("2026-07-10T14:00:00.000Z");
    const { core } = await setupOrderTest({
      clock: () => fixedNow,
      random: () => 0,
    });
    await core.seedInitialData();

    const created = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [12, 3],
      participantName: "  Maria   Fernanda Costa  ",
      participantWhatsapp: "(11) 98765-4321",
      participantEmail: "Maria@Exemplo.com",
      paymentMethod: "PIX",
    });

    expect(created.ok).toBe(true);
    if (!created.ok) return;

    expect(created.data.publicCode).toBe("PEDAAAAAA");
    expect(created.data.campaignSlug).toBe("acampamento-de-jovens");
    expect(created.data.participantName).toBe("Maria Fernanda Costa");
    expect(created.data.paymentMethod).toBe("PIX");
    expect(created.data.pixMode).toBe("STATIC");
    expect(created.data.status).toBe("RESERVED");
    expect(created.data.quantity).toBe(2);
    expect(created.data.totalCents).toBe(4000);
    expect(created.data.numbers).toEqual([
      { number: 3, label: "003" },
      { number: 12, label: "012" },
    ]);
    expect(created.data.createdAt).toBe("2026-07-10T14:00:00.000Z");
    expect(created.data.expiresAt).toBe("2026-07-10T14:30:00.000Z");
    expect(created.data.paidAt).toBeNull();
    expect(created.data.pixCopyPaste).toBe(
      "00020126460014br.gov.bcb.pix0124acampamento@igreja.local520400005303986540540.005802BR5923Igreja Comunidade Jovem6009SAO PAULO62130509PEDAAAAAA63043D31",
    );
    expect(created.data.pixQrCodeDataUrl).toMatch(/^data:image\/png;base64,/);

    const fetched = await core.getPublicOrderByCode("  pedaaaaaa ");
    expect(fetched).toEqual(created.data);
    expect(JSON.stringify(fetched)).not.toContain("987654321");
    expect(JSON.stringify(fetched)).not.toContain("maria@exemplo.com");

    const campaign = await core.getPublicCampaignBySlug("acampamento-de-jovens");
    expect(campaign?.pixMode).toBe("STATIC");
    expect(campaign?.acceptsCash).toBe(true);
    expect(campaign?.counters).toEqual({
      total: 500,
      available: 498,
      reserved: 2,
      paid: 0,
    });
    expect(campaign?.numbers[2]).toEqual({
      number: 3,
      label: "003",
      status: "RESERVED",
      participantName: "Maria Fernanda Costa",
    });
    expect(campaign?.numbers[11]).toEqual({
      number: 12,
      label: "012",
      status: "RESERVED",
      participantName: "Maria Fernanda Costa",
    });
    expect(JSON.stringify(campaign)).not.toContain("987654321");
    expect(JSON.stringify(campaign)).not.toContain("maria@exemplo.com");
  });

  it("normaliza acentos e respeita limites de caracteres do padrão EMVCo / BR Code no Pix Estático", async () => {
    const fixedNow = new Date("2026-07-10T15:00:00.000Z");
    const { core, db } = await setupOrderTest({
      clock: () => fixedNow,
      random: () => 0,
    });

    await db.prisma.campaign.create({
      data: {
        slug: "campanha-acentos",
        title: "Campanha Acentos",
        subtitle: "Subtítulo",
        description: "Descrição",
        prizeDescription: "Prêmio",
        drawRule: "Regra",
        status: "ACTIVE",
        totalNumbers: 100,
        unitPriceCents: 1550,
        maxNumbersPerOrder: 20,
        reservationExpirationMinutes: 30,
        pixMode: "STATIC",
        acceptsCash: false,
        pixKey: "+5511988887777",
        pixReceiverName: "Paróquia São João Batista da Serra",
        pixReceiverCity: "São José dos Campos",
      },
    });

    const created = await core.createOrder({
      campaignSlug: "campanha-acentos",
      numbers: [1, 2, 3],
      participantName: "Carlos Eduardo Souza",
      participantWhatsapp: "11988887777",
      paymentMethod: "PIX",
    });

    expect(created.ok).toBe(true);
    if (!created.ok) return;

    expect(created.data.totalCents).toBe(4650);
    expect(created.data.pixCopyPaste).toBe(
      "00020126360014br.gov.bcb.pix0114+5511988887777520400005303986540546.505802BR5925Paroquia Sao Joao Batista6015SAO JOSE DOS CA62130509PEDAAAAAA63042F56",
    );
  });

  it("permite Pedido em Dinheiro sem e-mail quando habilitado e bloqueia quando desabilitado na Campanha", async () => {
    const fixedNow = new Date("2026-07-10T16:00:00.000Z");
    const { core, db } = await setupOrderTest({
      clock: () => fixedNow,
      random: () => 0.25,
    });
    await core.seedInitialData();

    const cashOrder = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [42],
      participantName: "José Antônio Lima",
      participantWhatsapp: "11999998888",
      participantEmail: "   ",
      paymentMethod: "CASH",
    });

    expect(cashOrder.ok).toBe(true);
    if (!cashOrder.ok) return;

    expect(cashOrder.data.paymentMethod).toBe("CASH");
    expect(cashOrder.data.status).toBe("RESERVED");
    expect(cashOrder.data.pixCopyPaste).toBeNull();
    expect(cashOrder.data.pixQrCodeDataUrl).toBeNull();
    expect(cashOrder.data.expiresAt).toBe("2026-07-10T16:30:00.000Z");
    expect(cashOrder.data.numbers).toEqual([{ number: 42, label: "042" }]);

    await db.prisma.campaign.create({
      data: {
        slug: "campanha-somente-pix",
        title: "Campanha Somente Pix",
        subtitle: "Sem dinheiro",
        description: "Descrição",
        prizeDescription: "Prêmio",
        drawRule: "Regra",
        status: "ACTIVE",
        totalNumbers: 20,
        unitPriceCents: 1000,
        maxNumbersPerOrder: 5,
        reservationExpirationMinutes: 20,
        pixMode: "STATIC",
        acceptsCash: false,
        pixKey: "igreja@pix.local",
        pixReceiverName: "Igreja Local",
        pixReceiverCity: "SAO PAULO",
      },
    });

    const pixOnlyCampaign = await core.getPublicCampaignBySlug("campanha-somente-pix");
    expect(pixOnlyCampaign?.acceptsCash).toBe(false);

    const rejectedCash = await core.createOrder({
      campaignSlug: "campanha-somente-pix",
      numbers: [5],
      participantName: "Ana Paula Oliveira",
      participantWhatsapp: "11977776666",
      paymentMethod: "CASH",
    });

    expect(rejectedCash.ok).toBe(false);
    if (!rejectedCash.ok) {
      expect(rejectedCash.error.code).toBe("PAYMENT_METHOD_NOT_AVAILABLE");
    }

    const afterReject = await core.getPublicCampaignBySlug("campanha-somente-pix");
    expect(afterReject?.counters.available).toBe(20);
    expect(afterReject?.numbers[4].status).toBe("AVAILABLE");
  });

  it("valida nome completo, WhatsApp com DDD, e-mail opcional e lista de Números no fechamento do Pedido", async () => {
    const fixedNow = new Date("2026-07-10T17:00:00.000Z");
    const { core } = await setupOrderTest({ clock: () => fixedNow });
    await core.seedInitialData();

    const singleName = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [1],
      participantName: "Maria",
      participantWhatsapp: "11998765432",
      paymentMethod: "PIX",
    });
    expect(singleName.ok).toBe(false);
    if (!singleName.ok) {
      expect(singleName.error.code).toBe("INVALID_PARTICIPANT_NAME");
    }

    for (const badWhatsapp of ["12345", "00999999999", "11111111111"]) {
      const invalidPhone = await core.createOrder({
        campaignSlug: "acampamento-de-jovens",
        numbers: [1],
        participantName: "Maria Silva",
        participantWhatsapp: badWhatsapp,
        paymentMethod: "PIX",
      });
      expect(invalidPhone.ok).toBe(false);
      if (!invalidPhone.ok) {
        expect(invalidPhone.error.code).toBe("INVALID_WHATSAPP");
      }
    }

    const badEmail = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [1],
      participantName: "Maria Silva",
      participantWhatsapp: "+55 (21) 99876-5432",
      participantEmail: "email-invalido",
      paymentMethod: "PIX",
    });
    expect(badEmail.ok).toBe(false);
    if (!badEmail.ok) {
      expect(badEmail.error.code).toBe("INVALID_EMAIL");
    }

    const emptyNumbers = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [],
      participantName: "Maria Silva",
      participantWhatsapp: "+55 (21) 99876-5432",
      paymentMethod: "PIX",
    });
    expect(emptyNumbers.ok).toBe(false);
    if (!emptyNumbers.ok) {
      expect(emptyNumbers.error.code).toBe("INVALID_NUMBERS");
    }

    const outOfRange = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [0, 501],
      participantName: "Maria Silva",
      participantWhatsapp: "+55 (21) 99876-5432",
      paymentMethod: "PIX",
    });
    expect(outOfRange.ok).toBe(false);
    if (!outOfRange.ok) {
      expect(outOfRange.error.code).toBe("INVALID_NUMBERS");
    }

    const overLimit = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: Array.from({ length: 51 }, (_, index) => index + 1),
      participantName: "Maria Silva",
      participantWhatsapp: "+55 (21) 99876-5432",
      paymentMethod: "PIX",
    });
    expect(overLimit.ok).toBe(false);
    if (!overLimit.ok) {
      expect(overLimit.error.code).toBe("ORDER_LIMIT_EXCEEDED");
    }

    const acceptedInternationalPrefix = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [9],
      participantName: "Maria Silva",
      participantWhatsapp: "+55 (21) 99876-5432",
      paymentMethod: "PIX",
    });
    expect(acceptedInternationalPrefix.ok).toBe(true);
  });

  it("recusa Reserva em conflito sequencial ou concorrência simultânea sem gerar duplicidade nem reserva parcial", async () => {
    const fixedNow = new Date("2026-07-10T18:00:00.000Z");
    const { core } = await setupOrderTest({ clock: () => fixedNow });
    await core.seedInitialData();

    const first = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [5, 10],
      participantName: "Lucas Ferreira",
      participantWhatsapp: "11991112222",
      paymentMethod: "PIX",
    });
    expect(first.ok).toBe(true);

    const conflicting = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [4, 5, 6],
      participantName: "Beatriz Santos",
      participantWhatsapp: "11993334444",
      paymentMethod: "PIX",
    });
    expect(conflicting.ok).toBe(false);
    if (!conflicting.ok) {
      expect(conflicting.error.code).toBe("NUMBERS_UNAVAILABLE");
      expect(conflicting.error.unavailableNumbers).toEqual([5]);
    }

    const campaignAfterSeq = await core.getPublicCampaignBySlug("acampamento-de-jovens");
    expect(campaignAfterSeq?.numbers[3].status).toBe("AVAILABLE"); // 004
    expect(campaignAfterSeq?.numbers[4].status).toBe("RESERVED"); // 005
    expect(campaignAfterSeq?.numbers[5].status).toBe("AVAILABLE"); // 006
    expect(campaignAfterSeq?.counters.reserved).toBe(2);

    const [raceA, raceB] = await Promise.all([
      core.createOrder({
        campaignSlug: "acampamento-de-jovens",
        numbers: [20, 21],
        participantName: "Pedro Henrique",
        participantWhatsapp: "11995556666",
        paymentMethod: "PIX",
      }),
      core.createOrder({
        campaignSlug: "acampamento-de-jovens",
        numbers: [21, 22],
        participantName: "Julia Mendes",
        participantWhatsapp: "11997778888",
        paymentMethod: "PIX",
      }),
    ]);

    const winners = [raceA, raceB].filter((res) => res.ok);
    const losers = [raceA, raceB].filter((res) => !res.ok);

    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);

    const loser = losers[0];
    if (!loser.ok) {
      expect(loser.error.code).toBe("NUMBERS_UNAVAILABLE");
      expect(loser.error.unavailableNumbers).toEqual([21]);
    }

    const campaignAfterRace = await core.getPublicCampaignBySlug("acampamento-de-jovens");
    expect(campaignAfterRace?.counters.reserved).toBe(4); // [5, 10] + winner's 2 numbers
    if (raceA.ok) {
      expect(campaignAfterRace?.numbers[19].participantName).toBe("Pedro Henrique"); // 020
      expect(campaignAfterRace?.numbers[20].participantName).toBe("Pedro Henrique"); // 021
      expect(campaignAfterRace?.numbers[21].status).toBe("AVAILABLE"); // 022
    } else {
      expect(campaignAfterRace?.numbers[19].status).toBe("AVAILABLE"); // 020
      expect(campaignAfterRace?.numbers[20].participantName).toBe("Julia Mendes"); // 021
      expect(campaignAfterRace?.numbers[21].participantName).toBe("Julia Mendes"); // 022
    }
  });

  it("expira Reservas vencidas via relógio injetável e devolve Números para Disponível nas leituras e operações", async () => {
    let now = new Date("2026-07-10T14:00:00.000Z");
    const { core } = await setupOrderTest({
      clock: () => now,
      random: () => 0,
    });
    await core.seedInitialData();

    const firstOrder = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [7, 8],
      participantName: "Gabriel Almeida",
      participantWhatsapp: "11988881111",
      paymentMethod: "PIX",
    });
    expect(firstOrder.ok).toBe(true);
    if (!firstOrder.ok) return;

    // 1 segundo antes de vencer (29m59s): ainda deve permanecer Reservado
    now = new Date("2026-07-10T14:29:59.000Z");
    const beforeExpiryCampaign = await core.getPublicCampaignBySlug("acampamento-de-jovens");
    expect(beforeExpiryCampaign?.counters.reserved).toBe(2);
    expect(beforeExpiryCampaign?.numbers[6].status).toBe("RESERVED");
    expect(beforeExpiryCampaign?.numbers[7].status).toBe("RESERVED");

    const beforeExpiryOrder = await core.getPublicOrderByCode(firstOrder.data.publicCode);
    expect(beforeExpiryOrder?.status).toBe("RESERVED");
    expect(beforeExpiryOrder?.pixCopyPaste).not.toBeNull();

    // Exatamente no instante de expiração (30m00s): leitura pública reconcilia e libera
    now = new Date("2026-07-10T14:30:00.000Z");
    const afterExpiryCampaign = await core.getPublicCampaignBySlug("acampamento-de-jovens");
    expect(afterExpiryCampaign?.counters).toEqual({
      total: 500,
      available: 500,
      reserved: 0,
      paid: 0,
    });
    expect(afterExpiryCampaign?.numbers[6]).toEqual({
      number: 7,
      label: "007",
      status: "AVAILABLE",
      participantName: null,
    });
    expect(afterExpiryCampaign?.numbers[7]).toEqual({
      number: 8,
      label: "008",
      status: "AVAILABLE",
      participantName: null,
    });

    const afterExpiryOrder = await core.getPublicOrderByCode(firstOrder.data.publicCode);
    expect(afterExpiryOrder?.status).toBe("EXPIRED");
    expect(afterExpiryOrder?.numbers).toEqual([
      { number: 7, label: "007" },
      { number: 8, label: "008" },
    ]);
    expect(afterExpiryOrder?.pixCopyPaste).toBeNull();
    expect(afterExpiryOrder?.pixQrCodeDataUrl).toBeNull();

    // Outro Participante pode reservar os mesmos Números imediatamente após a expiração
    const secondOrder = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [7, 8],
      participantName: "Mariana Costa",
      participantWhatsapp: "11977772222",
      paymentMethod: "CASH",
    });
    expect(secondOrder.ok).toBe(true);
    if (!secondOrder.ok) return;
    expect(secondOrder.data.publicCode).not.toBe(firstOrder.data.publicCode);

    // Avança mais 30m e testa limpeza explícita + previewSelection / quickPickNumbers
    now = new Date("2026-07-10T15:00:00.000Z");
    const cleanupFirst = await core.expireOverdueReservations();
    expect(cleanupFirst).toEqual({ expiredCount: 1 });
    const cleanupRepeat = await core.expireOverdueReservations();
    expect(cleanupRepeat).toEqual({ expiredCount: 0 });

    const thirdOrder = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [15],
      participantName: "Rafael Teixeira",
      participantWhatsapp: "11966663333",
      paymentMethod: "PIX",
    });
    expect(thirdOrder.ok).toBe(true);

    // Avança para expirar thirdOrder sem chamar getPublicCampaignBySlug antes: previewSelection deve liberar [15]
    now = new Date("2026-07-10T15:30:00.000Z");
    const preview = await core.previewSelection({
      campaignSlug: "acampamento-de-jovens",
      selectedNumbers: [15],
    });
    expect(preview.ok).toBe(true);

    // Nova reserva em [16] e expiração antes de quickPickNumbers
    const fourthOrder = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [16],
      participantName: "Fernanda Rocha",
      participantWhatsapp: "11955554444",
      paymentMethod: "PIX",
    });
    expect(fourthOrder.ok).toBe(true);
    now = new Date("2026-07-10T16:00:00.000Z");

    const quickPick = await core.quickPickNumbers({
      campaignSlug: "acampamento-de-jovens",
      quantity: 1,
      alreadySelectedNumbers: [16],
    });
    expect(quickPick.ok).toBe(true);
  });
});
