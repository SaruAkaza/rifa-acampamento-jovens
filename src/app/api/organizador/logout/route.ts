import { NextResponse } from "next/server";
import { clearOrganizerSessionCookie } from "@/lib/session";

export async function POST() {
  await clearOrganizerSessionCookie();
  return NextResponse.json({ ok: true }, { status: 200 });
}
