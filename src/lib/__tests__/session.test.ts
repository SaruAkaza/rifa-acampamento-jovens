import { describe, expect, it } from "vitest";
import {
  createSessionToken,
  SESSION_TTL_SECONDS,
  verifySessionToken,
} from "../session";

describe("Sessão assinada de Organizador", () => {
  it("gera e valida token assinado e rejeita adulterações ou expiração", () => {
    const issuedAt = new Date("2026-12-01T10:00:00.000Z");
    const token = createSessionToken("org-123", issuedAt);

    const valid = verifySessionToken(token, new Date("2026-12-01T11:00:00.000Z"));
    expect(valid).toEqual({
      organizerId: "org-123",
      exp: issuedAt.getTime() + SESSION_TTL_SECONDS * 1000,
    });

    // Payload ou assinatura adulterados devem falhar
    const [payloadPart, sigPart] = token.split(".");
    const tamperedSig = `${sigPart.slice(0, -1)}${sigPart.endsWith("A") ? "B" : "A"}`;
    expect(verifySessionToken(`${payloadPart}.${tamperedSig}`, issuedAt)).toBeNull();

    const fakePayload = Buffer.from(
      JSON.stringify({ organizerId: "org-outro", exp: issuedAt.getTime() + 60_000 }),
      "utf8",
    ).toString("base64url");
    expect(verifySessionToken(`${fakePayload}.${sigPart}`, issuedAt)).toBeNull();

    // Token expirado deve falhar
    const expiredAt = new Date(issuedAt.getTime() + SESSION_TTL_SECONDS * 1000);
    expect(verifySessionToken(token, expiredAt)).toBeNull();
  });
});
