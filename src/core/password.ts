import { randomBytes, scryptSync } from "node:crypto";

/**
 * Gera um hash seguro usando scrypt com salt aleatório de 16 bytes.
 */
export function hashPassword(plainPassword: string): string {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = scryptSync(plainPassword, salt, 64).toString("hex");
  return `scrypt$${salt}$${derivedKey}`;
}
