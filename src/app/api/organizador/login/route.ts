import { NextResponse } from "next/server";
import {
  coreErrorResponse,
  internalErrorResponse,
  invalidJsonResponse,
} from "@/lib/api-errors";
import { getSeededCore } from "@/lib/core";
import { setOrganizerSessionCookie } from "@/lib/session";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      email?: unknown;
      password?: unknown;
    } | null;

    if (!body) {
      return invalidJsonResponse();
    }

    const core = await getSeededCore();
    const result = await core.authenticateOrganizer({
      email: typeof body.email === "string" ? body.email : "",
      password: typeof body.password === "string" ? body.password : "",
    });

    if (!result.ok) {
      return coreErrorResponse(result.error);
    }

    await setOrganizerSessionCookie(result.data.id);
    return NextResponse.json({ organizer: result.data }, { status: 200 });
  } catch {
    return internalErrorResponse("Não foi possível autenticar agora. Tente novamente.");
  }
}
