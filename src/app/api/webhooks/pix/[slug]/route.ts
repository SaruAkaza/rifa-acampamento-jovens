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

    const rawText = await request.text();
    let body: unknown = {};
    if (rawText.trim().length > 0) {
      try {
        body = JSON.parse(rawText);
      } catch {
        return invalidJsonResponse();
      }
    }

    const headers: Record<string, string | undefined> = {};
    request.headers.forEach((value, key) => {
      headers[key] = value;
    });

    const query: Record<string, string | undefined> = {};
    const url = new URL(request.url);
    url.searchParams.forEach((value, key) => {
      query[key] = value;
    });

    const core = await getSeededCore();
    const result = await core.handlePixWebhook({
      campaignSlug: slug,
      request: { headers, query, body },
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json(result.data, { status: 200 });
  } catch {
    return internalErrorResponse(
      "Não foi possível processar a notificação de pagamento Pix.",
    );
  }
}
