import { NextResponse } from "next/server";
import type { PaymentMethod } from "@/core";
import {
  coreErrorResponse,
  internalErrorResponse,
  invalidJsonResponse,
} from "@/lib/api-errors";
import { getSeededCore } from "@/lib/core";
import { resolveReceiptBaseUrlFromRequest } from "@/lib/receipt-url";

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
      sellerCode?: unknown;
    } | null;

    if (!body) {
      return invalidJsonResponse();
    }

    const numbers = Array.isArray(body.numbers)
      ? body.numbers.filter((item): item is number => typeof item === "number")
      : [];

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
      paymentMethod: body.paymentMethod as PaymentMethod,
      sellerCode: typeof body.sellerCode === "string" ? body.sellerCode : null,
      returnBaseUrl: resolveReceiptBaseUrlFromRequest(request),
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json(result.data, { status: 201 });
  } catch {
    return internalErrorResponse(
      "Não foi possível registrar o Pedido agora. Tente novamente.",
    );
  }
}
