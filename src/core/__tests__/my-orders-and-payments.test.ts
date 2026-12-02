import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { createCore } from "../index";
import { createLocalPreviewMailer } from "../adapters/email";
import {
  createMercadoPagoPixGateway,
  createSimulatedPixGateway,
} from "../adapters/pix-gateway";
import type { CoreDependencies } from "../types";
import { createIsolatedTestDb, type IsolatedTestDb } from "./test-db";

const activeDbs: IsolatedTestDb[] = [];

async function setupTest(options?: Omit<CoreDependencies, "prisma">) {
  const db = await createIsolatedTestDb();
  activeDbs.push(db);
  const core = createCore({ prisma: db.prisma, ...options });
  await core.seedInitialData();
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

describe("Core — Meus Números, Comprovante, Simulador Local e Pix Automático", () => {
  it("Meus Números lista todos os Pedidos do WhatsApp informado (mais recentes primeiro) sem expor Pedidos de outros Participantes", async () => {
    let now = new Date("2026-08-01T12:00:00.000Z");
    let seed = 0;
    const { core } = await setupTest({
      clock: () => now,
      random: () => {
        seed = (seed + 0.137) % 1;
        return seed;
      },
    });

    const first = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [7],
      participantName: "Ana Paula Lima",
      participantWhatsapp: "(11) 91234-5678",
      paymentMethod: "PIX",
    });
    now = new Date("2026-08-01T12:05:00.000Z");
    const second = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [8, 9],
      participantName: "Ana Paula Lima",
      participantWhatsapp: "+55 11 91234-5678",
      paymentMethod: "CASH",
    });
    const other = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [10],
      participantName: "Bruno Souza",
      participantWhatsapp: "11999990000",
      paymentMethod: "PIX",
    });
    expect(first.ok && second.ok && other.ok).toBe(true);
    if (!first.ok || !second.ok || !other.ok) return;

    const result = await core.listOrdersByWhatsapp({ whatsapp: "11 91234 5678" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.map((order) => order.publicCode)).toEqual([
      second.data.publicCode,
      first.data.publicCode,
    ]);
    // A Reserva Pix ativa permite reabrir QR Code e Copia e Cola.
    expect(result.data[1].status).toBe("RESERVED");
    expect(result.data[1].pixCopyPaste).toBe(first.data.pixCopyPaste);
    expect(result.data[1].pixQrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(JSON.stringify(result.data)).not.toContain("Bruno");

    const filtered = await core.listOrdersByWhatsapp({
      whatsapp: "11912345678",
      campaignSlug: "outra-campanha",
    });
    expect(filtered).toEqual({ ok: true, data: [] });

    const invalid = await core.listOrdersByWhatsapp({ whatsapp: "123" });
    expect(invalid.ok).toBe(false);
    if (invalid.ok) return;
    expect(invalid.error.code).toBe("INVALID_WHATSAPP");
  });

  it("Simulador Local aprova o Pedido em 1 clique, gera o Comprovante e é idempotente em aprovações repetidas", async () => {
    let now = new Date("2026-08-01T12:00:00.000Z");
    const { core } = await setupTest({
      clock: () => now,
      random: () => 0,
      environment: "development",
    });
    expect(core.isPaymentSimulatorEnabled()).toBe(true);

    const created = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [8, 7],
      participantName: "Ana Paula Lima",
      participantWhatsapp: "11912345678",
      paymentMethod: "PIX",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.data.receipt).toBeNull();

    now = new Date("2026-08-01T12:10:00.000Z");
    const approved = await core.simulatePaymentApproval(created.data.publicCode);
    expect(approved.ok).toBe(true);
    if (!approved.ok) return;

    expect(approved.data.status).toBe("PAID");
    expect(approved.data.paidAt).toBe("2026-08-01T12:10:00.000Z");
    expect(approved.data.pixCopyPaste).toBeNull();
    expect(approved.data.receipt).toEqual({
      publicCode: "PEDAAAAAA",
      participantName: "Ana Paula Lima",
      campaignTitle: "Acampamento de Jovens",
      numbers: ["007", "008"],
      totalCents: 4000,
      paidAt: "2026-08-01T12:10:00.000Z",
      shareText: [
        "✅ Comprovante de participação",
        "Campanha: Acampamento de Jovens",
        "Pedido: PEDAAAAAA",
        "Participante: Ana Paula Lima",
        "Números garantidos: 007, 008",
        "Valor pago: R$ 40,00",
        "Confirmado em: 01/08/2026 09:10",
      ].join("\n"),
    });

    const fetched = await core.getPublicOrderByCode(created.data.publicCode);
    expect(fetched).toEqual(approved.data);

    const campaign = await core.getPublicCampaignBySlug("acampamento-de-jovens");
    expect(campaign?.numbers[6].status).toBe("PAID");
    expect(campaign?.numbers[7].status).toBe("PAID");
    expect(campaign?.counters.paid).toBe(2);

    now = new Date("2026-08-01T13:00:00.000Z");
    const again = await core.simulatePaymentApproval(created.data.publicCode);
    expect(again).toEqual(approved);

    const missing = await core.simulatePaymentApproval("PEDNAOEXISTE");
    expect(missing.ok).toBe(false);
    if (missing.ok) return;
    expect(missing.error.code).toBe("ORDER_NOT_FOUND");
  });

  it("bloqueia o Simulador Local em produção sem alterar o Pedido", async () => {
    const { core } = await setupTest({
      clock: () => new Date("2026-08-01T12:00:00.000Z"),
      random: () => 0,
      environment: "production",
    });
    expect(core.isPaymentSimulatorEnabled()).toBe(false);

    const created = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [1],
      participantName: "Ana Paula Lima",
      participantWhatsapp: "11912345678",
      paymentMethod: "CASH",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const blocked = await core.simulatePaymentApproval(created.data.publicCode);
    expect(blocked.ok).toBe(false);
    if (blocked.ok) return;
    expect(blocked.error.code).toBe("SIMULATOR_DISABLED");

    const fetched = await core.getPublicOrderByCode(created.data.publicCode);
    expect(fetched?.status).toBe("RESERVED");
    expect(fetched?.receipt).toBeNull();
  });

  it("envia o Comprovante por e-mail uma única vez via Preview Local quando o Pedido tem e-mail", async () => {
    const mailer = createLocalPreviewMailer();
    const { core } = await setupTest({
      clock: () => new Date("2026-08-01T12:00:00.000Z"),
      random: () => 0,
      environment: "test",
      mailer,
    });

    const withEmail = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [21, 22],
      participantName: "Ana Paula Lima",
      participantWhatsapp: "11912345678",
      participantEmail: "Ana@Exemplo.com",
      paymentMethod: "PIX",
    });
    const withoutEmail = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [23],
      participantName: "Bruno Souza",
      participantWhatsapp: "11999990000",
      paymentMethod: "CASH",
    });
    expect(withEmail.ok && withoutEmail.ok).toBe(true);
    if (!withEmail.ok || !withoutEmail.ok) return;

    await core.simulatePaymentApproval(withEmail.data.publicCode);
    await core.simulatePaymentApproval(withEmail.data.publicCode);
    await core.simulatePaymentApproval(withoutEmail.data.publicCode);

    expect(mailer.previews).toHaveLength(1);
    const [preview] = mailer.previews;
    expect(preview.to).toBe("ana@exemplo.com");
    expect(preview.subject).toBe(
      `Comprovante do Pedido ${withEmail.data.publicCode} — Acampamento de Jovens`,
    );
    expect(preview.text).toContain("Números garantidos: 021, 022");
    expect(preview.text).toContain("Valor pago: R$ 40,00");
    expect(preview.html).toContain("021, 022");
  });

  it("nunca reverte o pagamento quando o envio do e-mail falha", async () => {
    const errors: unknown[] = [];
    const { core } = await setupTest({
      clock: () => new Date("2026-08-01T12:00:00.000Z"),
      random: () => 0,
      environment: "test",
      mailer: {
        async send() {
          throw new Error("Provedor de e-mail indisponível");
        },
      },
      logger: { info() {}, warn() {}, error: (...args: unknown[]) => errors.push(args) },
    });

    const created = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [30],
      participantName: "Ana Paula Lima",
      participantWhatsapp: "11912345678",
      participantEmail: "ana@exemplo.com",
      paymentMethod: "PIX",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const approved = await core.simulatePaymentApproval(created.data.publicCode);
    expect(approved.ok).toBe(true);
    if (!approved.ok) return;
    expect(approved.data.status).toBe("PAID");
    expect(errors).toHaveLength(1);

    const fetched = await core.getPublicOrderByCode(created.data.publicCode);
    expect(fetched?.status).toBe("PAID");
    expect(fetched?.receipt?.numbers).toEqual(["030"]);
  });

  it("Pix Automático gera cobrança dinâmica pelo gateway e o webhook confirma o Pedido de forma idempotente", async () => {
    const gateway = createSimulatedPixGateway();
    const mailer = createLocalPreviewMailer();
    const { core, db } = await setupTest({
      clock: () => new Date("2026-08-01T12:00:00.000Z"),
      random: () => 0,
      environment: "test",
      pixGateway: gateway,
      mailer,
    });
    await createAutomaticCampaign(db.prisma);

    const created = await core.createOrder({
      campaignSlug: "campanha-automatica",
      numbers: [5, 6],
      participantName: "Ana Paula Lima",
      participantWhatsapp: "11912345678",
      participantEmail: "ana@exemplo.com",
      paymentMethod: "PIX",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.data.pixMode).toBe("AUTOMATIC");
    expect(created.data.status).toBe("RESERVED");
    expect(created.data.totalCents).toBe(2000);

    const [charge] = gateway.charges;
    expect(charge).toMatchObject({
      externalReference: created.data.publicCode,
      amountCents: 2000,
      status: "PENDING",
    });
    expect(created.data.pixCopyPaste).toBe(charge.copyPaste);
    expect(created.data.pixQrCodeDataUrl).toMatch(/^data:image\/png;base64,/);

    // Notificação de pagamento ainda pendente não confirma nada.
    const pending = await core.handlePixWebhook({
      campaignSlug: "campanha-automatica",
      request: gateway.buildNotification(charge.paymentId, WEBHOOK_SECRET),
    });
    expect(pending).toEqual({
      ok: true,
      data: { outcome: "IGNORED", publicCode: created.data.publicCode },
    });
    expect((await core.getPublicOrderByCode(created.data.publicCode))?.status).toBe("RESERVED");

    // Notificação forjada é recusada.
    gateway.approve(charge.paymentId);
    const forged = await core.handlePixWebhook({
      campaignSlug: "campanha-automatica",
      request: gateway.buildNotification(charge.paymentId, "segredo-errado"),
    });
    expect(forged.ok).toBe(false);
    if (forged.ok) return;
    expect(forged.error.code).toBe("INVALID_WEBHOOK");
    expect((await core.getPublicOrderByCode(created.data.publicCode))?.status).toBe("RESERVED");

    const confirmed = await core.handlePixWebhook({
      campaignSlug: "campanha-automatica",
      request: gateway.buildNotification(charge.paymentId, WEBHOOK_SECRET),
    });
    expect(confirmed).toEqual({
      ok: true,
      data: { outcome: "CONFIRMED", publicCode: created.data.publicCode },
    });

    const repeated = await core.handlePixWebhook({
      campaignSlug: "campanha-automatica",
      request: gateway.buildNotification(charge.paymentId, WEBHOOK_SECRET),
    });
    expect(repeated).toEqual({
      ok: true,
      data: { outcome: "ALREADY_PAID", publicCode: created.data.publicCode },
    });

    const paid = await core.getPublicOrderByCode(created.data.publicCode);
    expect(paid?.status).toBe("PAID");
    expect(paid?.receipt?.numbers).toEqual(["05", "06"]);
    const campaign = await core.getPublicCampaignBySlug("campanha-automatica");
    expect(campaign?.counters).toEqual({ total: 50, available: 48, reserved: 0, paid: 2 });
    expect(mailer.previews).toHaveLength(1);
  });

  it("libera os Números quando o gateway falha ao gerar a cobrança do Pix Automático", async () => {
    const { core, db } = await setupTest({
      clock: () => new Date("2026-08-01T12:00:00.000Z"),
      random: () => 0,
      environment: "test",
      pixGateway: {
        async createCharge() {
          throw new Error("Gateway fora do ar");
        },
        async resolveNotification() {
          return { kind: "IGNORED" };
        },
      },
      logger: { info() {}, warn() {}, error() {} },
    });
    await createAutomaticCampaign(db.prisma);

    const created = await core.createOrder({
      campaignSlug: "campanha-automatica",
      numbers: [5],
      participantName: "Ana Paula Lima",
      participantWhatsapp: "11912345678",
      paymentMethod: "PIX",
    });
    expect(created.ok).toBe(false);
    if (created.ok) return;
    expect(created.error.code).toBe("PIX_GATEWAY_ERROR");

    const campaign = await core.getPublicCampaignBySlug("campanha-automatica");
    expect(campaign?.numbers[4].status).toBe("AVAILABLE");
    expect(campaign?.counters.reserved).toBe(0);
  });

  it("webhook tardio reativa Pedido expirado quando os Números seguem livres e sinaliza conflito quando já foram tomados", async () => {
    let now = new Date("2026-08-01T12:00:00.000Z");
    let seed = 0;
    const gateway = createSimulatedPixGateway();
    const { core, db } = await setupTest({
      clock: () => now,
      random: () => {
        seed = (seed + 0.211) % 1;
        return seed;
      },
      environment: "test",
      pixGateway: gateway,
    });
    await createAutomaticCampaign(db.prisma);

    const free = await core.createOrder({
      campaignSlug: "campanha-automatica",
      numbers: [1],
      participantName: "Ana Paula Lima",
      participantWhatsapp: "11912345678",
      paymentMethod: "PIX",
    });
    const taken = await core.createOrder({
      campaignSlug: "campanha-automatica",
      numbers: [2],
      participantName: "Bruno Souza",
      participantWhatsapp: "11999990000",
      paymentMethod: "PIX",
    });
    expect(free.ok && taken.ok).toBe(true);
    if (!free.ok || !taken.ok) return;

    // As duas Reservas expiram e outro Participante pega o Número 2.
    now = new Date("2026-08-01T12:31:00.000Z");
    const other = await core.createOrder({
      campaignSlug: "campanha-automatica",
      numbers: [2],
      participantName: "Carla Dias",
      participantWhatsapp: "11988887777",
      paymentMethod: "PIX",
    });
    expect(other.ok).toBe(true);
    expect((await core.getPublicOrderByCode(free.data.publicCode))?.status).toBe("EXPIRED");

    const [freeCharge, takenCharge] = gateway.charges;
    gateway.approve(freeCharge.paymentId);
    gateway.approve(takenCharge.paymentId);

    now = new Date("2026-08-01T12:32:00.000Z");
    const reactivated = await core.handlePixWebhook({
      campaignSlug: "campanha-automatica",
      request: gateway.buildNotification(freeCharge.paymentId, WEBHOOK_SECRET),
    });
    expect(reactivated).toEqual({
      ok: true,
      data: { outcome: "CONFIRMED", publicCode: free.data.publicCode },
    });
    const reactivatedOrder = await core.getPublicOrderByCode(free.data.publicCode);
    expect(reactivatedOrder?.status).toBe("PAID");
    expect(reactivatedOrder?.paidAt).toBe("2026-08-01T12:32:00.000Z");

    const conflict = await core.handlePixWebhook({
      campaignSlug: "campanha-automatica",
      request: gateway.buildNotification(takenCharge.paymentId, WEBHOOK_SECRET),
    });
    expect(conflict.ok).toBe(false);
    if (conflict.ok) return;
    expect(conflict.error.code).toBe("PAYMENT_CONFLICT");
    expect(conflict.error.unavailableNumbers).toEqual([2]);
    expect((await core.getPublicOrderByCode(taken.data.publicCode))?.status).toBe("EXPIRED");

    const campaign = await core.getPublicCampaignBySlug("campanha-automatica");
    expect(campaign?.numbers[0]).toMatchObject({ status: "PAID", participantName: "Ana Paula Lima" });
    expect(campaign?.numbers[1]).toMatchObject({ status: "RESERVED", participantName: "Carla Dias" });
  });

  it("adaptador Mercado Pago cria cobrança dinâmica, valida HMAC x-signature e confirma Pedido via webhook de forma idempotente", async () => {
    const requests: Array<{ url: string; method: string; headers: Record<string, string>; body?: string }> = [];
    let paymentStatus = "approved";
    const mpPaymentId = "987654321";
    const mpQrCode = "00020126580014br.gov.bcb.pix2536pix.mercadopago.com/qr/v2/teste";

    const stubFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      const headers = (init?.headers ?? {}) as Record<string, string>;
      requests.push({
        url,
        method,
        headers,
        body: typeof init?.body === "string" ? init.body : undefined,
      });

      if (url === "https://api.mercadopago.com/v1/payments" && method === "POST") {
        return new Response(
          JSON.stringify({
            id: Number(mpPaymentId),
            point_of_interaction: { transaction_data: { qr_code: mpQrCode } },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url === `https://api.mercadopago.com/v1/payments/${mpPaymentId}` && method === "GET") {
        return new Response(
          JSON.stringify({
            id: Number(mpPaymentId),
            status: paymentStatus,
            transaction_amount: 20,
            external_reference: "PEDAAAAAA",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response("Not Found", { status: 404 });
    };

    const gateway = createMercadoPagoPixGateway({
      notificationUrlFor: (slug) => `https://igreja.exemplo.org/api/webhooks/pix/${slug}`,
      fallbackPayerEmail: "fallback@igreja.local",
      fetchImpl: stubFetch,
    });

    const { core, db } = await setupTest({
      clock: () => new Date("2026-08-01T12:00:00.000Z"),
      random: () => 0,
      environment: "production",
      pixGateway: gateway,
    });
    await createAutomaticCampaign(db.prisma);

    const created = await core.createOrder({
      campaignSlug: "campanha-automatica",
      numbers: [11, 12],
      participantName: "Ana Paula Lima",
      participantWhatsapp: "11912345678",
      paymentMethod: "PIX",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    expect(created.data.pixCopyPaste).toBe(mpQrCode);
    expect(created.data.pixQrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(requests[0].headers["X-Idempotency-Key"]).toBe("PEDAAAAAA");
    expect(JSON.parse(requests[0].body ?? "{}")).toMatchObject({
      transaction_amount: 20,
      payment_method_id: "pix",
      external_reference: "PEDAAAAAA",
      notification_url: "https://igreja.exemplo.org/api/webhooks/pix/campanha-automatica",
      payer: { email: "fallback@igreja.local" },
    });

    const requestId = "req-mp-001";
    const ts = "1700000000";
    const validHmac = createHmac("sha256", WEBHOOK_SECRET)
      .update(`id:${mpPaymentId};request-id:${requestId};ts:${ts};`)
      .digest("hex");

    // Assinatura inválida deve ser rejeitada antes mesmo de consultar a API.
    const forged = await core.handlePixWebhook({
      campaignSlug: "campanha-automatica",
      request: {
        headers: {
          "x-request-id": requestId,
          "x-signature": `ts=${ts},v1=deadbeef`,
        },
        query: { type: "payment", "data.id": mpPaymentId },
        body: { type: "payment", data: { id: mpPaymentId } },
      },
    });
    expect(forged.ok).toBe(false);
    if (forged.ok) return;
    expect(forged.error.code).toBe("INVALID_WEBHOOK");
    expect(requests).toHaveLength(1);

    // Assinatura válida consulta o pagamento e confirma o Pedido.
    const validRequest = {
      headers: {
        "x-request-id": requestId,
        "x-signature": `ts=${ts},v1=${validHmac}`,
      },
      query: { type: "payment", "data.id": mpPaymentId },
      body: { type: "payment", data: { id: mpPaymentId } },
    };
    const confirmed = await core.handlePixWebhook({
      campaignSlug: "campanha-automatica",
      request: validRequest,
    });
    expect(confirmed).toEqual({
      ok: true,
      data: { outcome: "CONFIRMED", publicCode: "PEDAAAAAA" },
    });

    const repeated = await core.handlePixWebhook({
      campaignSlug: "campanha-automatica",
      request: validRequest,
    });
    expect(repeated).toEqual({
      ok: true,
      data: { outcome: "ALREADY_PAID", publicCode: "PEDAAAAAA" },
    });

    const paid = await core.getPublicOrderByCode("PEDAAAAAA");
    expect(paid?.status).toBe("PAID");
    expect(paid?.receipt?.numbers).toEqual(["11", "12"]);
  });
});

const WEBHOOK_SECRET = "segredo-webhook-123";

async function createAutomaticCampaign(prisma: IsolatedTestDb["prisma"]) {
  await prisma.campaign.create({
    data: {
      slug: "campanha-automatica",
      title: "Campanha Automática",
      subtitle: "Subtítulo",
      description: "Descrição",
      prizeDescription: "Prêmio",
      drawRule: "Regra",
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 1000,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "AUTOMATIC",
      acceptsCash: false,
      automaticPixProvider: "MERCADO_PAGO",
      automaticPixAccessToken: "APP_USR-TOKEN-TESTE",
      automaticPixWebhookSecret: WEBHOOK_SECRET,
    },
  });
}
