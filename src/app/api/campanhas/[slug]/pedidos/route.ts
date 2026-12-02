import { NextResponse } from "next/server";
import type { PaymentMethod } from "@/core";
import { getSeededCore } from "@/lib/core";
import { resolveReceiptBaseUrlFromRequest } from "@/lib/receipt-url";

const ERROR_STATUS_MAP: Record<string, number> = {
  CAMPAIGN_NOT_FOUND: 404,
  CAMPAIGN_NOT_ACTIVE: 409,
  INVALID_NUMBERS: 400,
  ORDER_LIMIT_EXCEEDED: 400,
  NUMBERS_UNAVAILABLE: 409,
  INVALID_PARTICIPANT_NAME: 400,
  INVALID_WHATSAPP: 400,
  INVALID_EMAIL: 400,
  INVALID_PAYMENT_METHOD: 400,
  PAYMENT_METHOD_NOT_AVAILABLE: 409,
  PIX_NOT_CONFIGURED: 409,
  PIX_GATEWAY_ERROR: 502,
  CARD_NOT_CONFIGURED: 409,
  CARD_GATEWAY_ERROR: 502,
};

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const body = (await request.json().catch(() => null)) as {
      numbers?: unknown;
      participantName?: unknown;
      participantWhatsapp?: unknown;
      participantEmail?: unknown;
      paymentMethod?: unknown;
    } | null;

    if (!body) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_REQUEST",
            message: "Envie os dados do Pedido em JSON válido.",
          },
        },
        { status: 400 },
      );
    }

    const numbers = Array.isArray(body.numbers)
      ? body.numbers.filter((item): item is number => typeof item === "number")
      : [];

    if (
      body.paymentMethod !== "PIX" &&
      body.paymentMethod !== "CARD" &&
      body.paymentMethod !== "CASH"
    ) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_PAYMENT_METHOD",
            message: "Forma de pagamento inválida. Escolha Pix, Cartão ou Dinheiro.",
          },
        },
        { status: 400 },
      );
    }
    const paymentMethod: PaymentMethod = body.paymentMethod;

    const core = await getSeededCore();
    const result = await core.createOrder({
      campaignSlug: slug,
      numbers,
      participantName:
        typeof body.participantName === "string" ? body.participantName : "",
      participantWhatsapp:
        typeof body.participantWhatsapp === "string" ? body.participantWhatsapp : "",
      participantEmail:
        typeof body.participantEmail === "string" ? body.participantEmail : null,
      paymentMethod,
      returnBaseUrl: resolveReceiptBaseUrlFromRequest(request),
    });

    if (!result.ok) {
      const status = ERROR_STATUS_MAP[result.error.code] ?? 400;
      return NextResponse.json({ error: result.error }, { status });
    }

    return NextResponse.json(result.data, { status: 201 });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Não foi possível registrar o Pedido agora. Tente novamente.",
        },
      },
      { status: 500 },
    );
  }
}
