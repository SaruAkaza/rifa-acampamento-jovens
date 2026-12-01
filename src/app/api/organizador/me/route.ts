import { NextResponse } from "next/server";
import { requireAuthenticatedOrganizerApi } from "@/lib/session";

export async function GET() {
  const auth = await requireAuthenticatedOrganizerApi();
  if (!auth.ok) {
    return auth.response;
  }
  return NextResponse.json({ organizer: auth.organizer }, { status: 200 });
}
