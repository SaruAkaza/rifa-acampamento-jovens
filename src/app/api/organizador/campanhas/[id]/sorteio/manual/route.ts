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

  let body: Record<string, unknown>;
  try {
    const parsed = (await request.json()) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return invalidJsonResponse();
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return invalidJsonResponse();
  }

  try {
    const { id } = await context.params;
    const number =
      typeof body.number === "number"
        ? body.number
        : typeof body.number === "string" && body.number.trim() !== ""
          ? Number(body.number)
          : Number.NaN;
    const note = typeof body.note === "string" ? body.note : null;
    const closeCampaign =
      typeof body.closeCampaign === "boolean" ? body.closeCampaign : undefined;

    const core = await getSeededCore();
    const result = await core.registerManualCampaignWinner(auth.organizer.id, id, {
      number,
      note,
      closeCampaign,
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ result: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível registrar o Número ganhador.");
  }
}
