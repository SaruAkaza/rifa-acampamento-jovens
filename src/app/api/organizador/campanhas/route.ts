import { NextResponse } from "next/server";
import {
  coreErrorResponse,
  internalErrorResponse,
  invalidJsonResponse,
} from "@/lib/api-errors";
import { parseCampaignMutationBody } from "@/lib/campaign-payload";
import { getSeededCore } from "@/lib/core";
import { requireAuthenticatedOrganizerApi } from "@/lib/session";

export async function GET() {
  const auth = await requireAuthenticatedOrganizerApi();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const core = await getSeededCore();
    const result = await core.listOrganizerCampaigns(auth.organizer.id);
    if (!result.ok) {
      return coreErrorResponse(result.error);
    }
    return NextResponse.json({ campaigns: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível listar as Campanhas.");
  }
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedOrganizerApi();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const rawBody = await request.json().catch(() => null);
    const input = parseCampaignMutationBody(rawBody);
    if (!input) {
      return invalidJsonResponse();
    }

    const core = await getSeededCore();
    const result = await core.createCampaign(auth.organizer.id, input);
    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ campaign: result.data }, { status: 201 });
  } catch {
    return internalErrorResponse("Não foi possível criar a Campanha agora.");
  }
}
