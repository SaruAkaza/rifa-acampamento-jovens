import { NextResponse } from "next/server";
import { coreErrorResponse, internalErrorResponse } from "@/lib/api-errors";
import { getSeededCore } from "@/lib/core";

export async function POST(
  _request: Request,
  context: { params: Promise<{ codigo: string }> },
) {
  try {
    const core = await getSeededCore();
    const { codigo } = await context.params;
    const result = await core.simulatePaymentApproval(codigo);

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    return NextResponse.json(result.data, { status: 200 });
  } catch {
    return internalErrorResponse(
      "Não foi possível simular a aprovação do pagamento agora.",
    );
  }
}
