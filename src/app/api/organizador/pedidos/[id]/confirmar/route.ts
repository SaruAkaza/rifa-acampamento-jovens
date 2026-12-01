import { NextResponse } from "next/server";
import { coreErrorResponse, internalErrorResponse } from "@/lib/api-errors";
import { getSeededCore } from "@/lib/core";
import { resolveReceiptBaseUrlFromRequest } from "@/lib/receipt-url";
import { requireAuthenticatedOrganizerApi } from "@/lib/session";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedOrganizerApi();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const { id } = await context.params;
    const core = await getSeededCore();
    const result = await core.confirmOrderPaymentManually(auth.organizer.id, id, {
      receiptBaseUrl: resolveReceiptBaseUrlFromRequest(request),
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ order: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível confirmar o pagamento do Pedido.");
  }
}
