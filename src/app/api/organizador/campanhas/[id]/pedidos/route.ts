import { NextResponse } from "next/server";
import type {
  OrderStatus,
  PaymentMethod,
  WhatsappDeliveryStatus,
} from "@/core/client";
import { coreErrorResponse, internalErrorResponse } from "@/lib/api-errors";
import { getSeededCore } from "@/lib/core";
import { resolveReceiptBaseUrlFromRequest } from "@/lib/receipt-url";
import { requireAuthenticatedOrganizerApi } from "@/lib/session";

function parseOrderStatusParam(value: string | null): OrderStatus | undefined {
  if (
    value === "RESERVED" ||
    value === "PAID" ||
    value === "EXPIRED" ||
    value === "CANCELLED"
  ) {
    return value;
  }
  return undefined;
}

function parsePaymentMethodParam(value: string | null): PaymentMethod | undefined {
  if (value === "PIX" || value === "CARD" || value === "CASH") {
    return value;
  }
  return undefined;
}

function parseWhatsappStatusParam(
  value: string | null,
): WhatsappDeliveryStatus | undefined {
  if (value === "PENDING" || value === "SENT") {
    return value;
  }
  return undefined;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedOrganizerApi();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim() || undefined;
    const status = parseOrderStatusParam(searchParams.get("status"));
    const paymentMethod = parsePaymentMethodParam(searchParams.get("paymentMethod"));
    const whatsappStatus = parseWhatsappStatusParam(searchParams.get("whatsappStatus"));

    const core = await getSeededCore();
    const result = await core.getOrganizerCampaignOrdersPanel(auth.organizer.id, id, {
      search,
      status,
      paymentMethod,
      whatsappStatus,
      receiptBaseUrl: resolveReceiptBaseUrlFromRequest(request),
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ panel: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível carregar os Pedidos da Campanha.");
  }
}
