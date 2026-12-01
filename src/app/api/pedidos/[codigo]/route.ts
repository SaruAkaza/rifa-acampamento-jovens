import { NextResponse } from "next/server";
import { getSeededCore } from "@/lib/core";

export async function GET(
  _request: Request,
  context: { params: Promise<{ codigo: string }> },
) {
  const { codigo } = await context.params;
  const core = await getSeededCore();
  const order = await core.getPublicOrderByCode(codigo);

  if (!order) {
    return NextResponse.json(
      { error: { code: "ORDER_NOT_FOUND", message: "Pedido não encontrado." } },
      { status: 404 },
    );
  }

  return NextResponse.json(order, { status: 200 });
}
