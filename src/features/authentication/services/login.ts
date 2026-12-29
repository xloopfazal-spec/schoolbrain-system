import "server-only";
import { randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { getDb } from "@/lib/db";
import { loginCredentialsSchema } from "../schemas/credentials";
import { hashPassword, verifyPassword } from "./password";
import { consumeLoginLimit } from "./rate-limit";

// The dummy hash avoids skipping Argon2 for unknown accounts.
let dummyHash: Promise<string> | undefined;
function dummy(): Promise<string> {
  return dummyHash ??= hashPassword(randomBytes(32).toString("base64url"));
}

function configuredLimit(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value >= 1 && value <= 10000 ? value : fallback;
}

export async function validateLogin(input: unknown, forwardedFor?: string, correlationId?: string) {
  const parsed = loginCredentialsSchema.safeParse(input);
  if (!parsed.success) {
    await getDb().authAuditLog.create({ data: { correlationId, event: "LOGIN_FAILED", outcome: "DENIED" } });
    return null;
  }
  const { schoolCode, userId, password } = parsed.data;
  // Opt in only when the edge proxy replaces this header with its own value.
  const candidate = forwardedFor?.split(",").at(-1)?.trim();
  const network = process.env.AUTH_TRUST_PROXY_IP === "true" && candidate && isIP(candidate) ? candidate : undefined;
  const [accountAllowed, networkAllowed] = await Promise.all([
    consumeLoginLimit("account", `${schoolCode}\0${userId}`, configuredLimit("AUTH_LOGIN_ACCOUNT_LIMIT", 10)),
    network ? consumeLoginLimit("network", network, configuredLimit("AUTH_LOGIN_NETWORK_LIMIT", 100)) : Promise.resolve(true),
  ]);
  if (!accountAllowed || !networkAllowed) {
    await getDb().authAuditLog.create({ data: { correlationId, event: "LOGIN_RATE_LIMITED", outcome: "DENIED" } });
    return null;
  }
  const membership = await getDb().schoolMembership.findFirst({
    where: { schoolLoginId: userId, school: { code: schoolCode } },
    include: { school: true, user: true, roles: true, credential: true },
  });
  const validPassword = await verifyPassword(membership?.credential?.passwordHash ?? await dummy(), password);
  if (!membership || !validPassword || !membership.school.isActive || membership.user.status !== "ACTIVE" ||
      membership.status !== "ACTIVE" || !membership.credential?.isActive || membership.roles.length === 0) {
    await getDb().authAuditLog.create({ data: { correlationId, schoolId: membership?.schoolId, targetMembershipId: membership?.id, event: "LOGIN_FAILED", outcome: "DENIED" } });
    return null;
  }
  await getDb().authAuditLog.create({ data: { correlationId, schoolId: membership.schoolId, actorMembershipId: membership.id, targetMembershipId: membership.id, event: "LOGIN_SUCCESS", outcome: "SUCCESS" } });
  return { id: membership.userId, membershipId: membership.id, sessionVersion: membership.credential.sessionVersion };
}
