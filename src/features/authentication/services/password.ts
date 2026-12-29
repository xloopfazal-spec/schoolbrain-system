import "server-only";
import * as argon2 from "argon2";

// OWASP minimum for Argon2id: 19 MiB, two iterations, one lane.
const options = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, options);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try { return await argon2.verify(hash, password); } catch { return false; }
}

export function passwordNeedsRehash(hash: string): boolean {
  try { return argon2.needsRehash(hash, options); } catch { return true; }
}
