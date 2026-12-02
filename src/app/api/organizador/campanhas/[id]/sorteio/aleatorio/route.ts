import { NextResponse } from "next/server";
import {
  coreErrorResponse,
  internalErrorResponse,
  invalidJsonResponse,
} from "@/lib/api-errors";
import { getSeededCore } from "@/lib/core";
import { requireAuthenticatedOrganizerApi } from "@/lib/session";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuthenticatedOrganizerApi();
  if (!auth.ok) {
    return auth.response;
  }

  let closeCampaign: boolean | undefined;
  const rawBody = await request.text();
  if (rawBody.trim().length > 0) {
    try {
      const body = JSON.parse(rawBody) as unknown;
      if (!body || typeof body !== "object") {
        return invalidJsonResponse();
      }
      const record = body as Record<string, unknown>;
      if (typeof record.closeCampaign === "boolean") {
        closeCampaign = record.closeCampaign;
      }
    } catch {
      return invalidJsonResponse();
    }
  }

  try {
    const { id } = await context.params;
    const core = await getSeededCore();
    const result = await core.drawRandomCampaignWinner(auth.organizer.id, id, {
      closeCampaign,
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ result: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível executar o sorteio aleatório.");
  }
}
