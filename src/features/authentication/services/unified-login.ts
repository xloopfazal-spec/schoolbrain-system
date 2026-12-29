import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { validateLogin } from "./login";
import { validateEmailLogin } from "./email-login";
import { consumeLoginLimit } from "./rate-limit";

const inputSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(1024),
  schoolCode: z.string().trim().max(100).optional(),
});

/** A school-scoped ID must resolve uniquely; no database row is chosen arbitrarily. */
export async function validateUnifiedLogin(input: unknown, forwardedFor?: string, correlationId?: string) {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return null;
  const { identifier, password } = parsed.data;
  const schoolCode = parsed.data.schoolCode?.toUpperCase();
  if (identifier.includes("@")) {
    return validateEmailLogin({ email: identifier, password, schoolCode }, forwardedFor, correlationId, true);
  }
  const userId = identifier.toUpperCase();
  if (userId.length > 100) return null;
  // Limit database lookups before resolving the school, including unknown identifiers.
  if (!(await consumeLoginLimit("unified-id", userId, 10))) return null;
  if (schoolCode) return validateLogin({ schoolCode, userId, password }, forwardedFor, correlationId);
  const matches = await getDb().schoolMembership.findMany({
    where: { schoolLoginId: userId },
    select: { school: { select: { code: true } } },
    take: 2,
  });
  // Dummy lookup performs the same password verification for absent or ambiguous IDs.
  const resolvedCode = matches.length === 1 ? matches[0].school.code : "__NO_MATCH__";
  const result = await validateLogin({ schoolCode: resolvedCode, userId, password }, forwardedFor, correlationId);
  return matches.length === 1 ? result : null;
}
