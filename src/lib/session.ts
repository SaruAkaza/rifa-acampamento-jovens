import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { OrganizerAccount } from "@/core/client";
import { getSeededCore } from "@/lib/core";

export const ORGANIZER_SESSION_COOKIE = "organizador_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

const DEV_FALLBACK_SECRET = "acao-entre-amigos-dev-session-secret";

interface SessionPayload {
  organizerId: string;
  exp: number;
}

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET deve estar configurada em produção.");
  }
  return DEV_FALLBACK_SECRET;
}

function signPayload(encodedPayload: string): string {
  return createHmac("sha256", getSessionSecret())
    .update(encodedPayload)
    .digest("base64url");
}

export function createSessionToken(organizerId: string, now = new Date()): string {
  const payload: SessionPayload = {
    organizerId,
    exp: now.getTime() + SESSION_TTL_SECONDS * 1000,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const signature = signPayload(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(
  token: string,
  now = new Date(),
): SessionPayload | null {
  if (typeof token !== "string" || !token) {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    return null;
  }

  const expectedSignature = signPayload(encodedPayload);
  const providedBuffer = Buffer.from(providedSignature, "utf8");
  const expectedBuffer = Buffer.from(expectedSignature, "utf8");
  if (providedBuffer.length !== expectedBuffer.length) {
    return null;
  }
  if (!timingSafeEqual(providedBuffer, expectedBuffer)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as unknown;

    if (!decoded || typeof decoded !== "object") {
      return null;
    }

    const candidate = decoded as Partial<SessionPayload>;
    if (
      typeof candidate.organizerId !== "string" ||
      !candidate.organizerId.trim() ||
      typeof candidate.exp !== "number" ||
      !Number.isFinite(candidate.exp)
    ) {
      return null;
    }

    if (candidate.exp <= now.getTime()) {
      return null;
    }

    return {
      organizerId: candidate.organizerId,
      exp: candidate.exp,
    };
  } catch {
    return null;
  }
}

export async function setOrganizerSessionCookie(organizerId: string): Promise<void> {
  const cookieStore = await cookies();
  const token = createSessionToken(organizerId);
  cookieStore.set(ORGANIZER_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearOrganizerSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(ORGANIZER_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getAuthenticatedOrganizer(): Promise<OrganizerAccount | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ORGANIZER_SESSION_COOKIE)?.value;
  if (!token) {
    return null;
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    return null;
  }

  const core = await getSeededCore();
  return core.getOrganizerById(payload.organizerId);
}

export async function requireAuthenticatedOrganizerPage(): Promise<OrganizerAccount> {
  const organizer = await getAuthenticatedOrganizer();
  if (!organizer) {
    redirect("/organizador/login");
  }
  return organizer;
}

export async function requireAuthenticatedOrganizerApi(): Promise<
  | { ok: true; organizer: OrganizerAccount }
  | { ok: false; response: NextResponse }
> {
  const organizer = await getAuthenticatedOrganizer();
  if (!organizer) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: {
            code: "UNAUTHORIZED",
            message: "Sessão de Organizador necessária.",
          },
        },
        { status: 401 },
      ),
    };
  }
  return { ok: true, organizer };
}
