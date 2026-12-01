import { NextResponse } from "next/server";
import type { WhatsappDeliveryStatus } from "@/core/client";
import {
  coreErrorResponse,
  internalErrorResponse,
  invalidJsonResponse,
} from "@/lib/api-errors";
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
    const result = await core.sendOrderWhatsappConfirmation(auth.organizer.id, id, {
      receiptBaseUrl: resolveReceiptBaseUrlFromRequest(request),
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json(result.data, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível registrar o envio no WhatsApp.");
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedOrganizerApi();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => null)) as { status?: unknown } | null;
    if (!body || typeof body.status !== "string") {
      return invalidJsonResponse();
    }

    const core = await getSeededCore();
    const result = await core.setOrderWhatsappStatus(
      auth.organizer.id,
      id,
      body.status as WhatsappDeliveryStatus,
      {
        receiptBaseUrl: resolveReceiptBaseUrlFromRequest(request),
      },
    );

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ order: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível atualizar o status de WhatsApp.");
  }
}
