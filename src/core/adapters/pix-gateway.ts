import { createHmac, timingSafeEqual } from "node:crypto";
import { buildStaticPixBrCode } from "../pix-brcode";
import type {
  CardCheckoutPreference,
  CreateCardCheckoutInput,
  CreatePixChargeInput,
  PixCharge,
  PixGateway,
  PixGatewayPaymentStatus,
  PixNotificationResolution,
  PixWebhookRequest,
} from "../types";

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

function headerValue(
  headers: Record<string, string | undefined>,
  name: string,
): string | undefined {
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) {
      return value;
    }
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Simulador Local
// ---------------------------------------------------------------------------

export interface SimulatedPixChargeRecord {
  paymentId: string;
  externalReference: string;
  amountCents: number;
  copyPaste: string;
  status: PixGatewayPaymentStatus;
}

export interface SimulatedPixGateway extends PixGateway {
  readonly charges: SimulatedPixChargeRecord[];
  /** Marca uma cobrança simulada como aprovada (sem movimentar dinheiro real). */
  approve(paymentId: string): void;
  /** Monta a notificação webhook que o gateway simulado enviaria. */
  buildNotification(paymentId: string, webhookSecret: string | null): PixWebhookRequest;
}

const SIMULATOR_SIGNATURE_HEADER = "x-simulator-signature";

function simulatorSignature(paymentId: string, secret: string): string {
  return createHmac("sha256", secret).update(`simulador:${paymentId}`).digest("hex");
}

/**
 * Adaptador Simulador Local de `Pix Automático`: gera payload Pix de teste e
 * permite confirmar pagamentos localmente em desenvolvimento e testes automatizados.
 */
export function createSimulatedPixGateway(): SimulatedPixGateway {
  const charges: SimulatedPixChargeRecord[] = [];

  return {
    charges,

    async createCharge(input: CreatePixChargeInput): Promise<PixCharge> {
      const paymentId = `SIM-${input.publicCode}`;
      const copyPaste = buildStaticPixBrCode({
        pixKey: "simulador@pix.local",
        receiverName: "SIMULADOR LOCAL",
        receiverCity: "LOCAL",
        amountCents: input.amountCents,
        txid: input.publicCode,
      });
      const existing = charges.find((charge) => charge.paymentId === paymentId);
      if (!existing) {
        charges.push({
          paymentId,
          externalReference: input.publicCode,
          amountCents: input.amountCents,
          copyPaste,
          status: "PENDING",
        });
      }
      return { gatewayPaymentId: paymentId, copyPaste };
    },

    async createCardCheckout(
      input: CreateCardCheckoutInput,
    ): Promise<CardCheckoutPreference> {
      const paymentId = `SIM-CARD-${input.publicCode}`;
      const existing = charges.find((charge) => charge.paymentId === paymentId);
      if (!existing) {
        charges.push({
          paymentId,
          externalReference: input.publicCode,
          amountCents: input.amountCents,
          copyPaste: "",
          status: "PENDING",
        });
      }
      const base = input.returnBaseUrl ? input.returnBaseUrl.replace(/\/$/, "") : "";
      const checkoutUrl = `${base}/pedidos/${encodeURIComponent(input.publicCode)}?simulador_checkout=1`;
      return {
        preferenceId: `SIM-PREF-${input.publicCode}`,
        checkoutUrl,
      };
    },

    approve(paymentId: string) {
      const charge = charges.find((item) => item.paymentId === paymentId);
      if (charge) {
        charge.status = "APPROVED";
      }
    },

    buildNotification(paymentId: string, webhookSecret: string | null): PixWebhookRequest {
      return {
        headers: webhookSecret
          ? { [SIMULATOR_SIGNATURE_HEADER]: simulatorSignature(paymentId, webhookSecret) }
          : {},
        query: {},
        body: { type: "payment", data: { id: paymentId } },
      };
    },

    async resolveNotification({ credentials, request }): Promise<PixNotificationResolution> {
      const body = request.body as { type?: unknown; data?: { id?: unknown } } | null;
      const paymentId = typeof body?.data?.id === "string" ? body.data.id : null;
      if (!paymentId || body?.type !== "payment") {
        return { kind: "IGNORED" };
      }

      if (credentials.webhookSecret) {
        const received = headerValue(request.headers, SIMULATOR_SIGNATURE_HEADER) ?? "";
        if (!safeEqual(received, simulatorSignature(paymentId, credentials.webhookSecret))) {
          return { kind: "INVALID" };
        }
      }

      const charge = charges.find((item) => item.paymentId === paymentId);
      if (!charge) {
        return { kind: "IGNORED" };
      }

      return {
        kind: "PAYMENT",
        gatewayPaymentId: charge.paymentId,
        status: charge.status,
        amountCents: charge.amountCents,
        externalReference: charge.externalReference,
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Mercado Pago
// ---------------------------------------------------------------------------

const MERCADO_PAGO_API = "https://api.mercadopago.com";

export interface MercadoPagoGatewayOptions {
  /** Monta a URL pública HTTPS que receberá as notificações (ou `null` para usar a configurada no painel). */
  notificationUrlFor?: (campaignSlug: string) => string | null;
  /** Monta a URL pública da página do Pedido para retorno após o Checkout Pro. */
  orderReturnUrlFor?: (publicCode: string) => string | null;
  /** E-mail usado como pagador quando o Participante não informou e-mail (exigido pela API). */
  fallbackPayerEmail?: string;
  fetchImpl?: typeof fetch;
}

function mapMercadoPagoStatus(raw: unknown): PixGatewayPaymentStatus {
  if (raw === "approved") return "APPROVED";
  if (raw === "rejected" || raw === "cancelled" || raw === "refunded" || raw === "charged_back") {
    return "REJECTED";
  }
  return "PENDING";
}

/**
 * Valida o cabeçalho `x-signature` do Mercado Pago:
 * HMAC-SHA256 de `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` com a assinatura secreta.
 */
export function verifyMercadoPagoSignature(input: {
  dataId: string;
  headers: Record<string, string | undefined>;
  secret: string;
}): boolean {
  const signature = headerValue(input.headers, "x-signature") ?? "";
  const requestId = headerValue(input.headers, "x-request-id");
  let ts = "";
  let v1 = "";
  for (const part of signature.split(",")) {
    const [key, value] = part.split("=", 2).map((item) => item?.trim() ?? "");
    if (key === "ts") ts = value;
    if (key === "v1") v1 = value;
  }
  if (!ts || !v1) {
    return false;
  }

  const id = /^[a-z0-9]+$/i.test(input.dataId) ? input.dataId.toLowerCase() : input.dataId;
  let manifest = `id:${id};`;
  if (requestId) {
    manifest += `request-id:${requestId};`;
  }
  manifest += `ts:${ts};`;

  const expected = createHmac("sha256", input.secret).update(manifest).digest("hex");
  return safeEqual(v1.toLowerCase(), expected);
}

function extractMercadoPagoPaymentId(request: PixWebhookRequest): string | null {
  const body = (request.body ?? {}) as {
    type?: unknown;
    topic?: unknown;
    data?: { id?: unknown };
  };
  const type = request.query.type ?? request.query.topic ?? body.type ?? body.topic;
  if (type !== "payment") {
    return null;
  }
  const rawId = request.query["data.id"] ?? request.query.id ?? body.data?.id;
  if (typeof rawId === "number") {
    return String(rawId);
  }
  return typeof rawId === "string" && rawId.trim() ? rawId.trim() : null;
}

/**
 * Adaptador real da API Pix do Mercado Pago: cria cobrança dinâmica e valida/consulta notificações.
 */
export function createMercadoPagoPixGateway(options: MercadoPagoGatewayOptions = {}): PixGateway {
  const fetchImpl = options.fetchImpl ?? fetch;

  return {
    async createCharge(input) {
      const notificationUrl = options.notificationUrlFor?.(input.campaignSlug) ?? null;
      const payerEmail = input.payerEmail ?? options.fallbackPayerEmail ?? null;
      if (!payerEmail) {
        throw new Error("O Mercado Pago exige e-mail do pagador para cobranças Pix.");
      }
      const [firstName, ...rest] = input.payerName.split(" ");

      const response = await fetchImpl(`${MERCADO_PAGO_API}/v1/payments`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${input.credentials.accessToken}`,
          "Content-Type": "application/json",
          "X-Idempotency-Key": input.publicCode,
        },
        body: JSON.stringify({
          transaction_amount: input.amountCents / 100,
          description: input.description.slice(0, 250),
          payment_method_id: "pix",
          external_reference: input.publicCode,
          date_of_expiration: input.expiresAt.toISOString().replace("Z", "+00:00"),
          ...(notificationUrl ? { notification_url: notificationUrl } : {}),
          payer: {
            email: payerEmail,
            first_name: firstName,
            last_name: rest.join(" ") || undefined,
          },
        }),
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`Mercado Pago respondeu ${response.status}: ${detail.slice(0, 300)}`);
      }

      const payload = (await response.json()) as {
        id?: number | string;
        point_of_interaction?: { transaction_data?: { qr_code?: string } };
      };
      const copyPaste = payload.point_of_interaction?.transaction_data?.qr_code;
      if (!payload.id || !copyPaste) {
        throw new Error("Resposta do Mercado Pago sem identificador ou código Pix.");
      }

      return { gatewayPaymentId: String(payload.id), copyPaste };
    },

    async createCardCheckout(
      input: CreateCardCheckoutInput,
    ): Promise<CardCheckoutPreference> {
      const notificationUrl = options.notificationUrlFor?.(input.campaignSlug) ?? null;
      const customOrderUrl = options.orderReturnUrlFor?.(input.publicCode)?.trim() || null;
      const fallbackBase = input.returnBaseUrl?.trim().replace(/\/$/, "") || null;
      const orderUrl =
        customOrderUrl ??
        (fallbackBase ? `${fallbackBase}/pedidos/${encodeURIComponent(input.publicCode)}` : null);
      const payerEmail = input.payerEmail ?? options.fallbackPayerEmail ?? null;

      const backUrls = orderUrl
        ? {
            success: `${orderUrl}?retorno=sucesso`,
            pending: `${orderUrl}?retorno=pendente`,
            failure: `${orderUrl}?retorno=falha`,
          }
        : undefined;
      const autoReturn =
        orderUrl && orderUrl.startsWith("https://") ? "approved" : undefined;

      const response = await fetchImpl(`${MERCADO_PAGO_API}/checkout/preferences`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${input.credentials.accessToken}`,
          "Content-Type": "application/json",
          "X-Idempotency-Key": `CARD-${input.publicCode}`,
        },
        body: JSON.stringify({
          items: [
            {
              title: input.campaignTitle.slice(0, 250),
              description: input.description.slice(0, 250),
              quantity: 1,
              currency_id: "BRL",
              unit_price: input.amountCents / 100,
            },
          ],
          external_reference: input.publicCode,
          payer: {
            name: input.payerName,
            ...(payerEmail ? { email: payerEmail } : {}),
          },
          payment_methods: {
            excluded_payment_types: [{ id: "ticket" }],
            installments: input.maxInstallments,
          },
          expires: true,
          expiration_date_to: input.expiresAt.toISOString().replace("Z", "+00:00"),
          ...(notificationUrl ? { notification_url: notificationUrl } : {}),
          ...(backUrls ? { back_urls: backUrls } : {}),
          ...(autoReturn ? { auto_return: autoReturn } : {}),
        }),
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`Mercado Pago respondeu ${response.status}: ${detail.slice(0, 300)}`);
      }

      const payload = (await response.json()) as {
        id?: number | string;
        init_point?: string;
        sandbox_init_point?: string;
      };
      const checkoutUrl = payload.init_point ?? payload.sandbox_init_point;
      if (!payload.id || !checkoutUrl) {
        throw new Error("Resposta do Mercado Pago sem link de Checkout Pro.");
      }

      return {
        preferenceId: String(payload.id),
        checkoutUrl,
      };
    },

    async resolveNotification({ credentials, request }) {
      const paymentId = extractMercadoPagoPaymentId(request);
      if (!paymentId) {
        return { kind: "IGNORED" };
      }

      if (
        credentials.webhookSecret &&
        !verifyMercadoPagoSignature({
          dataId: paymentId,
          headers: request.headers,
          secret: credentials.webhookSecret,
        })
      ) {
        return { kind: "INVALID" };
      }

      // A consulta autenticada à API é a fonte de verdade do status e do valor.
      const response = await fetchImpl(
        `${MERCADO_PAGO_API}/v1/payments/${encodeURIComponent(paymentId)}`,
        { headers: { Authorization: `Bearer ${credentials.accessToken}` } },
      );
      if (response.status === 404) {
        return { kind: "IGNORED" };
      }
      if (!response.ok) {
        throw new Error(`Mercado Pago respondeu ${response.status} ao consultar pagamento.`);
      }

      const payment = (await response.json()) as {
        id?: number | string;
        status?: string;
        transaction_amount?: number;
        external_reference?: string | null;
      };

      return {
        kind: "PAYMENT",
        gatewayPaymentId: String(payment.id ?? paymentId),
        status: mapMercadoPagoStatus(payment.status),
        amountCents: Math.round((payment.transaction_amount ?? 0) * 100),
        externalReference: payment.external_reference ?? null,
      };
    },
  };
}
