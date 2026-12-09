import { NextResponse } from "next/server";
import {
  coreErrorResponse,
  internalErrorResponse,
  invalidJsonResponse,
} from "@/lib/api-errors";
import { getSeededCore } from "@/lib/core";
import { requireAuthenticatedOrganizerApi } from "@/lib/session";

export async function GET() {
  const auth = await requireAuthenticatedOrganizerApi();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const core = await getSeededCore();
    const result = await core.listOrganizations(auth.organizer.id);
    if (!result.ok) {
      return coreErrorResponse(result.error);
    }
    return NextResponse.json({ organizations: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível listar as Organizações.");
  }
}

export async function POST(request: Request) {
  const auth = await requireAuthenticatedOrganizerApi();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
      slug?: unknown;
      description?: unknown;
      logoUrl?: unknown;
      primaryColor?: unknown;
      planName?: unknown;
      maxActiveCampaigns?: unknown;
      isActive?: unknown;
      masterOrganizerId?: unknown;
    } | null;

    if (!body) {
      return invalidJsonResponse();
    }

    const core = await getSeededCore();
    const result = await core.createOrganization(auth.organizer.id, {
      name: typeof body.name === "string" ? body.name : "",
      slug: typeof body.slug === "string" ? body.slug : "",
      description: typeof body.description === "string" ? body.description : "",
      logoUrl: typeof body.logoUrl === "string" ? body.logoUrl : null,
      primaryColor: typeof body.primaryColor === "string" ? body.primaryColor : null,
      planName: typeof body.planName === "string" ? body.planName : null,
      maxActiveCampaigns:
        typeof body.maxActiveCampaigns === "number" ? body.maxActiveCampaigns : null,
      isActive: typeof body.isActive === "boolean" ? body.isActive : true,
      masterOrganizerId:
        typeof body.masterOrganizerId === "string" ? body.masterOrganizerId : null,
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ organization: result.data }, { status: 201 });
  } catch {
    return internalErrorResponse("Não foi possível criar a Organização agora.");
  }
}
