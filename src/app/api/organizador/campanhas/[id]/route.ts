import { NextResponse } from "next/server";
import {
  coreErrorResponse,
  internalErrorResponse,
  invalidJsonResponse,
} from "@/lib/api-errors";
import { parseCampaignMutationBody } from "@/lib/campaign-payload";
import { getSeededCore } from "@/lib/core";
import { requireAuthenticatedOrganizerApi } from "@/lib/session";

export async function GET(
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
    const result = await core.getOrganizerCampaignById(auth.organizer.id, id);
    if (!result.ok) {
      return coreErrorResponse(result.error);
    }
    return NextResponse.json({ campaign: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível carregar a Campanha.");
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
    const rawBody = await request.json().catch(() => null);
    const input = parseCampaignMutationBody(rawBody);
    if (!input) {
      return invalidJsonResponse();
    }

    const core = await getSeededCore();
    const result = await core.updateCampaign(auth.organizer.id, id, input);
    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ campaign: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível atualizar a Campanha agora.");
  }
}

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
    const result = await core.deleteCampaign(auth.organizer.id, id);
    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ deleted: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível excluir a Campanha agora.");
  }
}
