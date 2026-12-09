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
    const result = await core.listOrganizers(auth.organizer.id);
    if (!result.ok) {
      return coreErrorResponse(result.error);
    }
    return NextResponse.json({ organizers: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível listar os Organizadores.");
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
      email?: unknown;
      password?: unknown;
      organizationId?: unknown;
      organizationRole?: unknown;
      isSuperAdmin?: unknown;
    } | null;

    if (!body) {
      return invalidJsonResponse();
    }

    const core = await getSeededCore();
    const result = await core.createOrganizer(auth.organizer.id, {
      name: typeof body.name === "string" ? body.name : "",
      email: typeof body.email === "string" ? body.email : "",
      password: typeof body.password === "string" ? body.password : "",
      organizationId: typeof body.organizationId === "string" ? body.organizationId : null,
      organizationRole:
        body.organizationRole === "ORG_MASTER" ? "ORG_MASTER" : "ORG_VIEWER",
      isSuperAdmin: Boolean(body.isSuperAdmin),
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ organizer: result.data }, { status: 201 });
  } catch {
    return internalErrorResponse("Não foi possível cadastrar o Organizador agora.");
  }
}
