import { NextResponse } from "next/server";
import {
  coreErrorResponse,
  internalErrorResponse,
  invalidJsonResponse,
} from "@/lib/api-errors";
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
    const result = await core.listCampaignMembers(auth.organizer.id, id);
    if (!result.ok) {
      return coreErrorResponse(result.error);
    }
    return NextResponse.json({ members: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível listar os editores da Campanha.");
  }
}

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
    const body = (await request.json().catch(() => null)) as {
      organizerId?: unknown;
    } | null;

    if (!body) {
      return invalidJsonResponse();
    }

    const core = await getSeededCore();
    const result = await core.upsertCampaignMember(auth.organizer.id, id, {
      organizerId: typeof body.organizerId === "string" ? body.organizerId : "",
      role: "EDITOR",
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ member: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível conceder permissão na Campanha.");
  }
}

export async function DELETE(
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
      organizerId?: unknown;
    } | null;

    if (!body) {
      return invalidJsonResponse();
    }

    const core = await getSeededCore();
    const result = await core.removeCampaignMember(
      auth.organizer.id,
      id,
      typeof body.organizerId === "string" ? body.organizerId : "",
    );

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json(result.data, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível revogar a permissão na Campanha.");
  }
}
