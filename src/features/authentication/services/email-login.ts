import "server-only";
import { isIP } from "node:net";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { consumeLoginLimit } from "./rate-limit";
import { hashPassword, verifyPassword } from "./password";

export const emailCredentialsSchema = z.object({ email: z.string().trim().max(254).pipe(z.email()).transform((email) => email.toLowerCase()), password: z.string().min(1).max(1024), schoolCode: z.string().trim().max(100).transform((value) => value.toUpperCase()).optional() });
let dummyHash: Promise<string> | undefined;
const dummy = () => dummyHash ??= hashPassword(randomBytes(32).toString("base64url"));

/** Email alone never links accounts, and ambiguous matching memberships fail closed. */
export async function validateEmailLogin(input: unknown, forwardedFor?: string, correlationId?: string, signalSchool = false) {
  const parsed = emailCredentialsSchema.safeParse(input);
  if (!parsed.success) {
    await getDb().authAuditLog.create({ data: { correlationId, event: "EMAIL_LOGIN_FAILED", outcome: "DENIED" } });
    return null;
  }
  const { email, password, schoolCode } = parsed.data;
  const candidate = forwardedFor?.split(",").at(-1)?.trim();
  const network = process.env.AUTH_TRUST_PROXY_IP === "true" && candidate && isIP(candidate) ? candidate : undefined;
  const accountLimit = Number(process.env.AUTH_LOGIN_ACCOUNT_LIMIT);
  const networkLimit = Number(process.env.AUTH_LOGIN_NETWORK_LIMIT);
  const limit = (n: number, fallback: number) => Number.isSafeInteger(n) && n >= 1 && n <= 10000 ? n : fallback;
  const [allowed, networkAllowed] = await Promise.all([
    consumeLoginLimit("email-account", email, limit(accountLimit, 10)),
    network ? consumeLoginLimit("network", network, limit(networkLimit, 100)) : Promise.resolve(true),
  ]);
  if (!allowed || !networkAllowed) {
    await getDb().authAuditLog.create({ data: { correlationId, event: "LOGIN_RATE_LIMITED", outcome: "DENIED" } });
    return null;
  }
  // Case-insensitive lookup fails closed if legacy mixed-case duplicates exist.
  const users = await getDb().user.findMany({
    where: { email: { equals: email, mode: "insensitive" } },
    take: 2,
    select: { id: true, status: true, emailVerified: true, memberships: { where: { status: "ACTIVE", school: { isActive: true } }, select: { id: true, schoolId: true, school: { select: { code: true } }, roles: { select: { role: true } }, credential: { select: { isActive: true, passwordHash: true, sessionVersion: true } } } } },
  });
  const user = users.length === 1 && users[0].emailVerified && users[0].status === "ACTIVE" ? users[0] : null;
  const memberships = user?.memberships.filter((member) => member.credential?.isActive && member.roles.length > 0 && (!schoolCode || member.school.code === schoolCode)) ?? [];
  const matches = [];
  if (!memberships.length) await verifyPassword(await dummy(), password);
  for (const member of memberships) if (member.credential && await verifyPassword(member.credential.passwordHash, password)) matches.push(member);
  if (signalSchool && matches.length > 1 && !schoolCode) throw new Error("SchoolContextRequired");
  if (!user || matches.length !== 1 || !matches[0].credential) {
    await getDb().authAuditLog.create({ data: { correlationId, event: "EMAIL_LOGIN_FAILED", outcome: "DENIED" } });
    return null;
  }
  const member = matches[0];
  await getDb().authAuditLog.create({ data: { correlationId, schoolId: member.schoolId, actorMembershipId: member.id, targetMembershipId: member.id, event: "EMAIL_LOGIN_SUCCESS", outcome: "SUCCESS" } });
  return { id: user.id, membershipId: member.id, sessionVersion: member.credential!.sessionVersion };
}
