import { NextResponse } from "next/server";
import {
  coreErrorResponse,
  internalErrorResponse,
  invalidJsonResponse,
} from "@/lib/api-errors";
import { getSeededCore } from "@/lib/core";

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
    } | null;

    if (!body) {
      return invalidJsonResponse();
    }

    const core = await getSeededCore();
    const result = await core.registerPublicCampaignSeller(slug, {
      name: typeof body.name === "string" ? body.name : "",
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ seller: result.data }, { status: 201 });
  } catch {
    return internalErrorResponse("Não foi possível concluir seu cadastro de vendedor.");
  }
}
