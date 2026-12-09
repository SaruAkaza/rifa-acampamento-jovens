import { NextResponse } from "next/server";
import type { OrganizationRole } from "@/core/client";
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

  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => null)) as {
      organizerId?: unknown;
      role?: unknown;
    } | null;

    if (!body) {
      return invalidJsonResponse();
    }

    const core = await getSeededCore();
    const result = await core.upsertOrganizationMember(auth.organizer.id, id, {
      organizerId: typeof body.organizerId === "string" ? body.organizerId : "",
      role: (typeof body.role === "string" ? body.role : "") as OrganizationRole,
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ member: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível atualizar o membro da organização.");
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
    const result = await core.removeOrganizationMember(
      auth.organizer.id,
      id,
      typeof body.organizerId === "string" ? body.organizerId : "",
    );

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json(result.data, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível remover o membro da organização.");
  }
}
