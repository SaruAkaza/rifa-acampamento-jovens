import { NextResponse } from "next/server";
import { coreErrorResponse, internalErrorResponse } from "@/lib/api-errors";
import { getSeededCore } from "@/lib/core";
import { requireAuthenticatedOrganizerApi } from "@/lib/session";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedOrganizerApi();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const { id } = await context.params;
    const core = await getSeededCore();
    const result = await core.deleteOrder(auth.organizer.id, id);
    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ deleted: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível excluir o Pedido agora.");
  }
}
