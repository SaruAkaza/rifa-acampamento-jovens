import { NextResponse } from "next/server";
import { coreErrorResponse, internalErrorResponse } from "@/lib/api-errors";
import { getSeededCore } from "@/lib/core";
import { requireAuthenticatedOrganizerApi } from "@/lib/session";

export async function GET(request: Request) {
  const auth = await requireAuthenticatedOrganizerApi();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const { searchParams } = new URL(request.url);
    const campaignId = searchParams.get("campaignId")?.trim() || undefined;
    const search = searchParams.get("search")?.trim() || undefined;
    const dateFrom = searchParams.get("dateFrom")?.trim() || undefined;
    const dateTo = searchParams.get("dateTo")?.trim() || undefined;

    const core = await getSeededCore();
    const result = await core.getOrganizerDashboard(auth.organizer.id, {
      campaignId,
      search,
      dateFrom,
      dateTo,
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ dashboard: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível carregar o Dashboard Gerencial.");
  }
}
