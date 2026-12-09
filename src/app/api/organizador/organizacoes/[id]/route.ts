import { NextResponse } from "next/server";
import {
  coreErrorResponse,
  internalErrorResponse,
  invalidJsonResponse,
} from "@/lib/api-errors";
import { getSeededCore } from "@/lib/core";
import { requireAuthenticatedOrganizerApi } from "@/lib/session";

export async function PUT(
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
      name?: unknown;
      slug?: unknown;
      description?: unknown;
      logoUrl?: unknown;
      primaryColor?: unknown;
      planName?: unknown;
      maxActiveCampaigns?: unknown;
      isActive?: unknown;
    } | null;

    if (!body) {
      return invalidJsonResponse();
    }

    const core = await getSeededCore();
    const result = await core.updateOrganization(auth.organizer.id, id, {
      name: typeof body.name === "string" ? body.name : "",
      slug: typeof body.slug === "string" ? body.slug : "",
      description: typeof body.description === "string" ? body.description : "",
      logoUrl: typeof body.logoUrl === "string" ? body.logoUrl : null,
      primaryColor: typeof body.primaryColor === "string" ? body.primaryColor : null,
      planName: typeof body.planName === "string" ? body.planName : undefined,
      maxActiveCampaigns:
        body.maxActiveCampaigns === null || typeof body.maxActiveCampaigns === "number"
          ? body.maxActiveCampaigns
          : undefined,
      isActive: typeof body.isActive === "boolean" ? body.isActive : undefined,
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ organization: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível atualizar a Organização.");
  }
}
