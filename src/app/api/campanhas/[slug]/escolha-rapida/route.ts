import { NextResponse } from "next/server";
import { getSeededCore } from "@/lib/core";

const ERROR_STATUS_MAP: Record<string, number> = {
  CAMPAIGN_NOT_FOUND: 404,
  CAMPAIGN_NOT_ACTIVE: 409,
  INVALID_QUANTITY: 400,
  INVALID_NUMBERS: 400,
  ORDER_LIMIT_EXCEEDED: 400,
  INSUFFICIENT_AVAILABLE_NUMBERS: 409,
  NUMBERS_UNAVAILABLE: 409,
};

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const body = (await request.json().catch(() => null)) as {
      quantity?: unknown;
      alreadySelectedNumbers?: unknown;
    } | null;

    if (!body || typeof body.quantity !== "number") {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_QUANTITY",
            message: "Informe uma quantidade numérica válida.",
          },
        },
        { status: 400 },
      );
    }

    const alreadySelectedNumbers = Array.isArray(body.alreadySelectedNumbers)
      ? body.alreadySelectedNumbers.filter(
          (item): item is number => typeof item === "number",
        )
      : [];

    const core = await getSeededCore();
    const result = await core.quickPickNumbers({
      campaignSlug: slug,
      quantity: body.quantity,
      alreadySelectedNumbers,
    });

    if (!result.ok) {
      const status = ERROR_STATUS_MAP[result.error.code] ?? 400;
      return NextResponse.json({ error: result.error }, { status });
    }

    return NextResponse.json(result.data, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Não foi possível selecionar os Números agora. Tente novamente.",
        },
      },
      { status: 500 },
    );
  }
}
