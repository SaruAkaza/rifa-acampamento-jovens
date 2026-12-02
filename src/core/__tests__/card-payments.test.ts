import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { createCore } from "../index";
import type { EmailMessage } from "../types";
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

describe("Core — Pagamento com Cartão via Mercado Pago Checkout Pro", () => {
  it("configura Campanha com Cartão (parcelas, taxa opcional e meta), exige Access Token ao publicar com Pix Estático e nunca expõe segredos", async () => {
    const { core, organizer } = await setupTest();

    // Tentar publicar Campanha com Pix Estático + Cartão sem Access Token deve falhar
    const missingToken = await core.createCampaign(organizer.id, {
      title: "Acampamento Cartão Sem Token",
      slug: "acampamento-cartao-sem-token",
      subtitle: "Subtítulo",
      description: "Descrição",
      prizeDescription: "Prêmio",
      drawRule: "Regra",
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 2500,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      acceptsCard: true,
      cardFeeBasisPoints: 499,
      cardMaxInstallments: 6,
      goalCents: 125000,
      pixKey: "igreja@pix.local",
      pixReceiverName: "Igreja Jovens",
      pixReceiverCity: "SAO PAULO",
      images: [],
    });

    expect(missingToken.ok).toBe(false);
    if (!missingToken.ok) {
      expect(missingToken.error.code).toBe("INVALID_PIX_CONFIG");
    }

    // Parcelas inválidas (< 1 ou > 12) e taxa fora de 0..3000 devem falhar
    const invalidInstallments = await core.createCampaign(organizer.id, {
      title: "Acampamento Parcelas Inválidas",
      slug: "acampamento-parcelas-invalidas",
      subtitle: "Subtítulo",
      description: "Descrição",
      prizeDescription: "Prêmio",
      drawRule: "Regra",
      status: "DRAFT",
      totalNumbers: 50,
      unitPriceCents: 2500,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: false,
      acceptsCard: true,
      cardFeeBasisPoints: 0,
      cardMaxInstallments: 15,
      automaticPixAccessToken: "APP_USR-CARD-TOKEN",
      images: [],
    });
    expect(invalidInstallments.ok).toBe(false);
    if (!invalidInstallments.ok) {
      expect(invalidInstallments.error.code).toBe("INVALID_CAMPAIGN_DATA");
    }

    const invalidFee = await core.createCampaign(organizer.id, {
      title: "Acampamento Taxa Inválida",
      slug: "acampamento-taxa-invalida",
      subtitle: "Subtítulo",
      description: "Descrição",
      prizeDescription: "Prêmio",
      drawRule: "Regra",
      status: "DRAFT",
      totalNumbers: 50,
      unitPriceCents: 2500,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: false,
      acceptsCard: true,
      cardFeeBasisPoints: 3500,
      cardMaxInstallments: 6,
      automaticPixAccessToken: "APP_USR-CARD-TOKEN",
      images: [],
    });
    expect(invalidFee.ok).toBe(false);
    if (!invalidFee.ok) {
      expect(invalidFee.error.code).toBe("INVALID_CAMPAIGN_DATA");
    }

    // Criar Campanha ACTIVE com Pix Estático + Cartão + Access Token
    const created = await core.createCampaign(organizer.id, {
      title: "Acampamento Pix e Cartão",
      slug: "acampamento-pix-e-cartao",
      subtitle: "Pix taxa zero + Cartão até 6x",
      description: "Descrição completa",
      prizeDescription: "Prêmio especial",
      drawRule: "Loteria Federal",
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 2000,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      acceptsCard: true,
      cardFeeBasisPoints: 499,
      cardMaxInstallments: 6,
      goalCents: 100000,
      pixKey: "igreja@pix.local",
      pixReceiverName: "Igreja Jovens",
      pixReceiverCity: "SAO PAULO",
      automaticPixProvider: "MERCADO_PAGO",
      automaticPixAccessToken: "APP_USR-CARD-SECRET-123",
      automaticPixWebhookSecret: "whsec-card-123",
      images: [],
    });

    expect(created.ok).toBe(true);
    if (!created.ok) return;

    expect(created.data.acceptsCard).toBe(true);
    expect(created.data.cardFeeBasisPoints).toBe(499);
    expect(created.data.cardMaxInstallments).toBe(6);
    expect(created.data.goalCents).toBe(100000);
    expect(created.data.automaticPixProvider).toBe("MERCADO_PAGO");
    expect(created.data.hasAutomaticPixAccessToken).toBe(true);
    expect(created.data.hasAutomaticPixWebhookSecret).toBe(true);
    expect(JSON.stringify(created.data)).not.toContain("APP_USR-CARD-SECRET-123");
    expect(JSON.stringify(created.data)).not.toContain("whsec-card-123");

    // Editar sem reenviar token preserva o token salvo
    const updated = await core.updateCampaign(organizer.id, created.data.id, {
      title: "Acampamento Pix e Cartão",
      slug: "acampamento-pix-e-cartao",
      subtitle: "Atualizada",
      description: "Descrição completa",
      prizeDescription: "Prêmio especial",
      drawRule: "Loteria Federal",
      status: "ACTIVE",
      totalNumbers: 50,
      unitPriceCents: 2000,
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: true,
      acceptsCard: true,
      cardFeeBasisPoints: 0,
      cardMaxInstallments: 12,
      goalCents: null,
      pixKey: "igreja@pix.local",
      pixReceiverName: "Igreja Jovens",
      pixReceiverCity: "SAO PAULO",
      images: [],
    });

    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.data.hasAutomaticPixAccessToken).toBe(true);
    expect(updated.data.cardFeeBasisPoints).toBe(0);
    expect(updated.data.cardMaxInstallments).toBe(12);
    expect(updated.data.goalCents).toBeNull();

    // Vitrine pública recebe configurações não sensíveis de cartão e nunca o token
    const publicDetail = await core.getPublicCampaignBySlug("acampamento-pix-e-cartao");
    expect(publicDetail).not.toBeNull();
    expect(publicDetail?.acceptsCard).toBe(true);
    expect(publicDetail?.cardFeeBasisPoints).toBe(0);
    expect(publicDetail?.cardMaxInstallments).toBe(12);
    expect("goalCents" in (publicDetail ?? {})).toBe(false);
    expect(JSON.stringify(publicDetail)).not.toContain("APP_USR-CARD-SECRET-123");
  });

  it("bloqueia Cartão quando desabilitado na Campanha", async () => {
    const { core } = await setupTest({
      pixGateway: createSimulatedPixGateway(),
    });

    const blocked = await core.createOrder({
      campaignSlug: "acampamento-de-jovens",
      numbers: [1, 2],
      participantName: "Lucas Ferreira",
      participantWhatsapp: "11988887777",
      paymentMethod: "CARD",
    });

    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.error.code).toBe("PAYMENT_METHOD_NOT_AVAILABLE");
    }
  });

  it("calcula taxa opcional do cartão em centavos inteiros no servidor, cria preferência Checkout Pro no Mercado Pago e desfaz reserva se o gateway falhar", async () => {
    const mpRequests: Array<{ url: string; headers: Record<string, string>; body: unknown }> = [];
    const fakeFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const headersObj: Record<string, string> = {};
      if (init?.headers && typeof init.headers === "object" && !Array.isArray(init.headers)) {
        for (const [k, v] of Object.entries(init.headers)) {
          if (typeof v === "string") headersObj[k] = v;
        }
      }
      const parsedBody =
        typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : null;
      mpRequests.push({ url, headers: headersObj, body: parsedBody });

      if (url.endsWith("/checkout/preferences")) {
        if ((parsedBody as { external_reference?: string } | null)?.external_reference === "FAIL") {
          return new Response("gateway unavailable", { status: 503 });
        }
        return new Response(
          JSON.stringify({
            id: "pref-mp-12345",
            init_point: "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-mp-12345",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response("not found", { status: 404 });
    };

    const mpGateway = createMercadoPagoPixGateway({
      fetchImpl: fakeFetch,
      notificationUrlFor: (slug) => `https://igreja.example.org/api/webhooks/pix/${slug}`,
      orderReturnUrlFor: (code) => `https://igreja.example.org/pedidos/${code}`,
      fallbackPayerEmail: "contato@igreja.example.org",
    });

    let now = new Date("2026-09-01T14:00:00.000Z");
    const { core, organizer, db } = await setupTest({
      clock: () => now,
      random: () => 0.1,
      pixGateway: mpGateway,
    });

    // Campanha com taxa de 4,99% (499 bps) e limite de 6x
    const campaignRes = await core.createCampaign(organizer.id, {
      title: "Acampamento Com Taxa",
      slug: "acampamento-com-taxa",
      subtitle: "Cartão até 6x",
      description: "Descrição",
      prizeDescription: "Prêmio",
      drawRule: "Regra",
      status: "ACTIVE",
      totalNumbers: 40,
      unitPriceCents: 2000, // R$ 20,00
      maxNumbersPerOrder: 10,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: false,
      acceptsCard: true,
      cardFeeBasisPoints: 499,
      cardMaxInstallments: 6,
      pixKey: "igreja@pix.local",
      pixReceiverName: "Igreja Jovens",
      pixReceiverCity: "SAO PAULO",
      automaticPixProvider: "MERCADO_PAGO",
      automaticPixAccessToken: "APP_USR-MP-PROD-TOKEN",
      images: [],
    });
    expect(campaignRes.ok).toBe(true);

    // 3 números * R$ 20,00 = 6000 centavos; 4,99% de 6000 = round(299.4) = 299 centavos; total = 6299
    const orderRes = await core.createOrder({
      campaignSlug: "acampamento-com-taxa",
      numbers: [4, 5, 6],
      participantName: "Mariana Oliveira",
      participantWhatsapp: "11977776666",
      participantEmail: "mariana@exemplo.com",
      paymentMethod: "CARD",
    });

    expect(orderRes.ok).toBe(true);
    if (!orderRes.ok) return;

    expect(orderRes.data.paymentMethod).toBe("CARD");
    expect(orderRes.data.subtotalCents).toBe(6000);
    expect(orderRes.data.cardFeeCents).toBe(299);
    expect(orderRes.data.totalCents).toBe(6299);
    expect(orderRes.data.cardMaxInstallments).toBe(6);
    expect(orderRes.data.checkoutUrl).toBe(
      "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-mp-12345",
    );
    expect(orderRes.data.pixCopyPaste).toBeNull();
    expect(orderRes.data.pixQrCodeDataUrl).toBeNull();

    // Verifica payload enviado ao Mercado Pago Checkout Pro
    expect(mpRequests).toHaveLength(1);
    expect(mpRequests[0].url).toBe("https://api.mercadopago.com/checkout/preferences");
    expect(mpRequests[0].headers.Authorization).toBe("Bearer APP_USR-MP-PROD-TOKEN");
    expect(mpRequests[0].body).toMatchObject({
      external_reference: orderRes.data.publicCode,
      notification_url: "https://igreja.example.org/api/webhooks/pix/acampamento-com-taxa",
      auto_return: "approved",
      items: [
        expect.objectContaining({
          quantity: 1,
          currency_id: "BRL",
          unit_price: 62.99,
        }),
      ],
      payment_methods: {
        excluded_payment_types: [{ id: "ticket" }],
        installments: 6,
      },
      back_urls: {
        success: `https://igreja.example.org/pedidos/${orderRes.data.publicCode}?retorno=sucesso`,
        pending: `https://igreja.example.org/pedidos/${orderRes.data.publicCode}?retorno=pendente`,
        failure: `https://igreja.example.org/pedidos/${orderRes.data.publicCode}?retorno=falha`,
      },
    });

    // Verifica persistência separada de cardFeeCents no banco
    const persisted = await db.prisma.order.findUniqueOrThrow({
      where: { publicCode: orderRes.data.publicCode },
    });
    expect(persisted.cardFeeCents).toBe(299);
    expect(persisted.totalCents).toBe(6299);
    expect(persisted.checkoutUrl).toBe(
      "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-mp-12345",
    );

    // Simula falha do gateway Checkout Pro: reserva deve ser cancelada e números liberados
    const failingGateway = createMercadoPagoPixGateway({
      fetchImpl: async () => new Response("erro mp", { status: 500 }),
    });
    const failingCore = createCore({
      prisma: db.prisma,
      clock: () => now,
      random: () => 0.2,
      pixGateway: failingGateway,
    });

    const failedOrder = await failingCore.createOrder({
      campaignSlug: "acampamento-com-taxa",
      numbers: [10, 11],
      participantName: "Pedro Henrique",
      participantWhatsapp: "11966665555",
      paymentMethod: "CARD",
    });

    expect(failedOrder.ok).toBe(false);
    if (!failedOrder.ok) {
      expect(failedOrder.error.code).toBe("CARD_GATEWAY_ERROR");
    }

    const campaignAfterFailure = await core.getPublicCampaignBySlug("acampamento-com-taxa");
    expect(campaignAfterFailure?.numbers[9].status).toBe("AVAILABLE");
    expect(campaignAfterFailure?.numbers[10].status).toBe("AVAILABLE");
  });

  it("confirma Pedido em Cartão de forma idempotente via webhook do Mercado Pago (mesmo com Pix Estático), gera Comprovante e envia e-mail único", async () => {
    const sentEmails: EmailMessage[] = [];
    const webhookSecret = "segredo-mp-cartao";
    let paymentLookupId = "99887766";
    let orderPublicCode = "";

    const fakeFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/checkout/preferences")) {
        return new Response(
          JSON.stringify({
            id: "pref-mp-webhook",
            init_point: "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-mp-webhook",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.endsWith(`/v1/payments/${paymentLookupId}`)) {
        return new Response(
          JSON.stringify({
            id: 99887766,
            status: "approved",
            transaction_amount: 42.0,
            external_reference: orderPublicCode,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("not found", { status: 404 });
    };

    const mpGateway = createMercadoPagoPixGateway({ fetchImpl: fakeFetch });
    let now = new Date("2026-09-02T10:00:00.000Z");

    const { core, organizer } = await setupTest({
      clock: () => now,
      random: () => 0.15,
      pixGateway: mpGateway,
      mailer: {
        async send(message) {
          sentEmails.push(message);
        },
      },
    });

    const camp = await core.createCampaign(organizer.id, {
      title: "Acampamento Cartão Webhook",
      slug: "acampamento-cartao-webhook",
      subtitle: "Pix Estático + Cartão",
      description: "Desc",
      prizeDescription: "Prêmio",
      drawRule: "Regra",
      status: "ACTIVE",
      totalNumbers: 30,
      unitPriceCents: 2000,
      maxNumbersPerOrder: 5,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: false,
      acceptsCard: true,
      cardFeeBasisPoints: 500, // 5%
      cardMaxInstallments: 6,
      pixKey: "igreja@pix.local",
      pixReceiverName: "Igreja Jovens",
      pixReceiverCity: "SAO PAULO",
      automaticPixProvider: "MERCADO_PAGO",
      automaticPixAccessToken: "APP_USR-WEBHOOK-TEST",
      automaticPixWebhookSecret: webhookSecret,
      images: [],
    });
    expect(camp.ok).toBe(true);

    // 2 números * 2000 = 4000; + 5% (200) = 4200 (R$ 42,00)
    const order = await core.createOrder({
      campaignSlug: "acampamento-cartao-webhook",
      numbers: [3, 4],
      participantName: "Gabriel Almeida",
      participantWhatsapp: "11955554444",
      participantEmail: "gabriel@exemplo.com",
      paymentMethod: "CARD",
    });
    expect(order.ok).toBe(true);
    if (!order.ok) return;
    orderPublicCode = order.data.publicCode;

    // Assinatura inválida deve ser rejeitada
    const invalidSig = await core.handlePixWebhook({
      campaignSlug: "acampamento-cartao-webhook",
      request: {
        headers: {
          "x-signature": "ts=1700000000,v1=assinatura-falsa",
          "x-request-id": "req-1",
        },
        query: {},
        body: { type: "payment", data: { id: paymentLookupId } },
      },
    });
    expect(invalidSig.ok).toBe(false);
    if (!invalidSig.ok) {
      expect(invalidSig.error.code).toBe("INVALID_WEBHOOK");
    }

    const ts = "1700000000";
    const requestId = "req-mp-card-1";
    const manifest = `id:${paymentLookupId};request-id:${requestId};ts:${ts};`;
    const validSignature = createHmac("sha256", webhookSecret).update(manifest).digest("hex");

    now = new Date("2026-09-02T10:05:00.000Z");
    const confirmed = await core.handlePixWebhook({
      campaignSlug: "acampamento-cartao-webhook",
      request: {
        headers: {
          "x-signature": `ts=${ts},v1=${validSignature}`,
          "x-request-id": requestId,
        },
        query: {},
        body: { type: "payment", data: { id: paymentLookupId } },
      },
    });

    expect(confirmed).toEqual({
      ok: true,
      data: { outcome: "CONFIRMED", publicCode: orderPublicCode },
    });
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toBe("gabriel@exemplo.com");

    // Reentrega idempotente do webhook
    const repeated = await core.handlePixWebhook({
      campaignSlug: "acampamento-cartao-webhook",
      request: {
        headers: {
          "x-signature": `ts=${ts},v1=${validSignature}`,
          "x-request-id": requestId,
        },
        query: {},
        body: { type: "payment", data: { id: paymentLookupId } },
      },
    });
    expect(repeated).toEqual({
      ok: true,
      data: { outcome: "ALREADY_PAID", publicCode: orderPublicCode },
    });
    expect(sentEmails).toHaveLength(1);

    const paidOrder = await core.getPublicOrderByCode(orderPublicCode);
    expect(paidOrder?.status).toBe("PAID");
    expect(paidOrder?.receipt?.totalCents).toBe(4200);
    expect(paidOrder?.receipt?.numbers).toEqual(["03", "04"]);
    expect(paidOrder?.checkoutUrl).toBeNull();

    const campaignAfter = await core.getPublicCampaignBySlug("acampamento-cartao-webhook");
    expect(campaignAfter?.numbers[2].status).toBe("PAID");
    expect(campaignAfter?.numbers[3].status).toBe("PAID");
  });

  it("permite aprovar Pedido em Cartão via Simulador Local em desenvolvimento e bloqueia em produção", async () => {
    const simulator = createSimulatedPixGateway();
    const { core, organizer, db } = await setupTest({
      environment: "development",
      pixGateway: simulator,
    });

    const camp = await core.createCampaign(organizer.id, {
      title: "Acampamento Simulador Cartão",
      slug: "acampamento-simulador-cartao",
      subtitle: "Teste local",
      description: "Desc",
      prizeDescription: "Prêmio",
      drawRule: "Regra",
      status: "ACTIVE",
      totalNumbers: 20,
      unitPriceCents: 1500,
      maxNumbersPerOrder: 5,
      reservationExpirationMinutes: 30,
      pixMode: "STATIC",
      acceptsCash: false,
      acceptsCard: true,
      cardFeeBasisPoints: 0,
      cardMaxInstallments: 3,
      pixKey: "igreja@pix.local",
      pixReceiverName: "Igreja Jovens",
      pixReceiverCity: "SAO PAULO",
      automaticPixAccessToken: "APP_USR-SIM-CARD",
      images: [],
    });
    expect(camp.ok).toBe(true);

    const order = await core.createOrder({
      campaignSlug: "acampamento-simulador-cartao",
      numbers: [1, 2],
      participantName: "Sofia Mendes",
      participantWhatsapp: "11944443333",
      paymentMethod: "CARD",
      returnBaseUrl: "http://localhost:3000",
    });
    expect(order.ok).toBe(true);
    if (!order.ok) return;

    expect(order.data.checkoutUrl).toContain(`/pedidos/${order.data.publicCode}`);
    expect(order.data.totalCents).toBe(3000);

    const simulated = await core.simulatePaymentApproval(order.data.publicCode);
    expect(simulated.ok).toBe(true);
    if (!simulated.ok) return;
    expect(simulated.data.status).toBe("PAID");
    expect(simulated.data.receipt?.totalCents).toBe(3000);

    // Em produção, o Simulador Local fica bloqueado
    const prodCore = createCore({
      prisma: db.prisma,
      environment: "production",
      pixGateway: simulator,
    });
    expect(prodCore.isPaymentSimulatorEnabled()).toBe(false);
    const prodBlocked = await prodCore.simulatePaymentApproval(order.data.publicCode);
    expect(prodBlocked.ok).toBe(false);
    if (!prodBlocked.ok) {
      expect(prodBlocked.error.code).toBe("SIMULATOR_DISABLED");
    }
  });
});
