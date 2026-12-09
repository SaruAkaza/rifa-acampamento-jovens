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
    const result = await core.listCampaignSellers(auth.organizer.id, id);
    if (!result.ok) {
      return coreErrorResponse(result.error);
    }
    return NextResponse.json({ sellers: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível listar os vendedores da Campanha.");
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
      name?: unknown;
      code?: unknown;
    } | null;

    if (!body) {
      return invalidJsonResponse();
    }

    const core = await getSeededCore();
    const result = await core.createCampaignSeller(auth.organizer.id, id, {
      name: typeof body.name === "string" ? body.name : "",
      code: typeof body.code === "string" ? body.code : null,
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ seller: result.data }, { status: 201 });
  } catch {
    return internalErrorResponse("Não foi possível cadastrar o vendedor.");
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
      sellerId?: unknown;
    } | null;

    if (!body) {
      return invalidJsonResponse();
    }

    const core = await getSeededCore();
    const result = await core.deleteCampaignSeller(
      auth.organizer.id,
      id,
      typeof body.sellerId === "string" ? body.sellerId : "",
    );

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json(result.data, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível remover o vendedor.");
  }
}
