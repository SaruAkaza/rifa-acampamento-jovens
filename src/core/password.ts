import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/**
 * Gera um hash seguro usando scrypt com salt aleatório de 16 bytes.
 */
export function hashPassword(plainPassword: string): string {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = scryptSync(plainPassword, salt, 64).toString("hex");
  return `scrypt$${salt}$${derivedKey}`;
}

/**
 * Verifica uma senha em texto plano contra um hash no formato scrypt$salt$hex.
 */
export function verifyPassword(plainPassword: string, storedHash: string): boolean {
  if (typeof plainPassword !== "string" || typeof storedHash !== "string") {
    return false;
  }

  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }

  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex || !/^[0-9a-f]+$/i.test(expectedHex)) {
    return false;
  }

  try {
    const expectedBuffer = Buffer.from(expectedHex, "hex");
    if (expectedBuffer.length === 0) {
      return false;
    }
    const derivedBuffer = scryptSync(plainPassword, salt, expectedBuffer.length);
    if (derivedBuffer.length !== expectedBuffer.length) {
      return false;
    }
    return timingSafeEqual(derivedBuffer, expectedBuffer);
  } catch {
    return false;
  }
}
