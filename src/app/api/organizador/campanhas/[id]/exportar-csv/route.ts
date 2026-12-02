import { NextResponse } from "next/server";
import { coreErrorResponse, internalErrorResponse } from "@/lib/api-errors";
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
    const result = await core.exportPaidNumbersCsv(auth.organizer.id, id);

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    const safeFilename = result.data.filename.replace(/[^a-zA-Z0-9._-]/g, "_");

    return new NextResponse(result.data.content, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return internalErrorResponse("Não foi possível exportar o CSV de Números Pagos.");
  }
}
