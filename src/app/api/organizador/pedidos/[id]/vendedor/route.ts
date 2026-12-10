import { NextResponse } from "next/server";
import {
  coreErrorResponse,
  internalErrorResponse,
  invalidJsonResponse,
} from "@/lib/api-errors";
import { getSeededCore } from "@/lib/core";
import { requireAuthenticatedOrganizerApi } from "@/lib/session";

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
    const body = (await request.json().catch(() => null)) as {
      sellerId?: unknown;
    } | null;

    if (!body) {
      return invalidJsonResponse();
    }

    const core = await getSeededCore();
    const result = await core.assignOrderSeller(
      auth.organizer.id,
      id,
      typeof body.sellerId === "string" ? body.sellerId : null,
    );

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ order: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível atribuir o vendedor ao Pedido.");
  }
}
