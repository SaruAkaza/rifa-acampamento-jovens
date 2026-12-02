import { NextResponse } from "next/server";
import {
  coreErrorResponse,
  internalErrorResponse,
  invalidJsonResponse,
} from "@/lib/api-errors";
import { getSeededCore } from "@/lib/core";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      whatsapp?: unknown;
      campaignSlug?: unknown;
    } | null;

    if (!body || typeof body !== "object") {
      return invalidJsonResponse();
    }

    const whatsapp = typeof body.whatsapp === "string" ? body.whatsapp : "";
    const campaignSlug =
      typeof body.campaignSlug === "string" && body.campaignSlug.trim()
        ? body.campaignSlug.trim()
        : null;

    const core = await getSeededCore();
    const result = await core.listOrdersByWhatsapp({ whatsapp, campaignSlug });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json({ orders: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse(
      "Não foi possível consultar seus Pedidos agora. Tente novamente.",
    );
  }
}
