import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { AccountTokenPurpose } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { newPasswordSchema } from "../schemas/credentials";
import { hashPassword } from "./password";
import { requireRole } from "./authorization";
import { consumeLoginLimit } from "./rate-limit";

function digest(token: string): string { return createHash("sha256").update(token).digest("hex"); }
function tokenLifetimeMinutes(): number {
  const value = Number(process.env.AUTH_TOKEN_LIFETIME_MINUTES);
  return Number.isInteger(value) && value >= 5 && value <= 60 ? value : 20;
}

/** Call only after a school administrator has verified the person's identity. */
export async function issueAccountToken(targetMembershipId: string, purpose: AccountTokenPurpose): Promise<string> {
  const actor = await requireRole("ADMIN");
  if (purpose !== "ACTIVATION" && purpose !== "PASSWORD_RESET") throw new Error("Request denied.");
  const raw = randomBytes(32).toString("base64url");
  await getDb().$transaction(async (tx) => {
    // Serialize issuance and consumption for a membership.
    await tx.$queryRaw`SELECT "id" FROM "SchoolMembership" WHERE "id" = ${targetMembershipId}::uuid FOR UPDATE`;
    const admin = await tx.schoolMembership.findUnique({ where: { id: actor.id }, include: { school: true, user: true, credential: true, roles: true } });
    const target = await tx.schoolMembership.findUnique({ where: { id: targetMembershipId }, include: { school: true, user: true, credential: true } });
    if (!admin || admin.schoolId !== actor.schoolId || admin.status !== "ACTIVE" || !admin.school.isActive ||
        admin.user.status !== "ACTIVE" || !admin.credential?.isActive || admin.credential.sessionVersion !== actor.credential?.sessionVersion || !admin.roles.some((role) => role.role === "ADMIN") ||
        !target || target.schoolId !== actor.schoolId || !target.school.isActive || target.user.status !== "ACTIVE" ||
        (purpose === "ACTIVATION" ? !["PENDING", "ACTIVE"].includes(target.status) || !!target.credential : target.status !== "ACTIVE" || !target.credential?.isActive)) {
      throw new Error("Request denied.");
    }
    await tx.accountSecurityToken.updateMany({ where: { schoolId: actor.schoolId, membershipId: target.id, purpose, consumedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.accountSecurityToken.create({ data: { schoolId: actor.schoolId, membershipId: target.id, issuedById: actor.id, purpose, tokenHash: digest(raw), expiresAt: new Date(Date.now() + tokenLifetimeMinutes() * 60000) } });
    await tx.authAuditLog.create({ data: { schoolId: actor.schoolId, actorMembershipId: actor.id, targetMembershipId: target.id, event: `${purpose}_ISSUED`, outcome: "SUCCESS" } });
  });
  return raw;
}

export async function consumeAccountToken(raw: string, purpose: AccountTokenPurpose, password: string): Promise<void> {
  if ((purpose !== "ACTIVATION" && purpose !== "PASSWORD_RESET") || !/^[A-Za-z0-9_-]{43}$/.test(raw) || !newPasswordSchema.safeParse(password).success) throw new Error("Invalid or expired request.");
  const hash = digest(raw);
  if (!(await consumeLoginLimit("security-token", hash, 10))) throw new Error("Invalid or expired request.");
  const passwordHash = await hashPassword(password);
  await getDb().$transaction(async (tx) => {
    const candidate = await tx.accountSecurityToken.findUnique({ where: { tokenHash: hash } });
    if (!candidate || candidate.purpose !== purpose) throw new Error("Invalid or expired request.");
    await tx.$queryRaw`SELECT "id" FROM "SchoolMembership" WHERE "id" = ${candidate.membershipId}::uuid FOR UPDATE`;
    const member = await tx.schoolMembership.findUnique({ where: { id: candidate.membershipId }, include: { school: true, user: true, credential: true, roles: true } });
    if (!member || member.schoolId !== candidate.schoolId || !member.school.isActive || member.user.status !== "ACTIVE" || member.roles.length === 0 ||
        (purpose === "ACTIVATION" ? !["PENDING", "ACTIVE"].includes(member.status) || !!member.credential : member.status !== "ACTIVE" || !member.credential?.isActive)) throw new Error("Invalid or expired request.");
    const now = new Date();
    const consumed = await tx.accountSecurityToken.updateMany({ where: { id: candidate.id, purpose, consumedAt: null, revokedAt: null, expiresAt: { gt: now } }, data: { consumedAt: now } });
    if (consumed.count !== 1) throw new Error("Invalid or expired request.");
    if (purpose === "ACTIVATION") {
      await tx.authCredential.create({ data: { membershipId: member.id, passwordHash, isActive: true, activatedAt: now, passwordChangedAt: now } });
      await tx.schoolMembership.update({ where: { id: member.id }, data: { status: "ACTIVE" } });
    } else {
      await tx.authCredential.update({ where: { membershipId: member.id }, data: { passwordHash, passwordChangedAt: now, sessionVersion: { increment: 1 } } });
    }
    await tx.accountSecurityToken.updateMany({ where: { membershipId: member.id, purpose, consumedAt: null, revokedAt: null }, data: { revokedAt: now } });
    await tx.authAuditLog.create({ data: { schoolId: member.schoolId, targetMembershipId: member.id, event: `${purpose}_COMPLETED`, outcome: "SUCCESS" } });
  });
}

export async function revokeActivationTokens(targetMembershipId: string): Promise<number> {
  const actor = await requireRole("ADMIN");
  return getDb().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SchoolMembership" WHERE "id" = ${targetMembershipId}::uuid FOR UPDATE`;
    const admin = await tx.schoolMembership.findUnique({ where: { id: actor.id }, include: { school: true, user: true, credential: true, roles: true } });
    const target = await tx.schoolMembership.findUnique({ where: { id: targetMembershipId } });
    if (!admin || admin.schoolId !== actor.schoolId || admin.status !== "ACTIVE" || !admin.school.isActive || admin.user.status !== "ACTIVE" ||
        !admin.credential?.isActive || admin.credential.sessionVersion !== actor.credential?.sessionVersion || !admin.roles.some((role) => role.role === "ADMIN") ||
        !target || target.schoolId !== actor.schoolId) throw new Error("Request denied.");
    await tx.emailChallenge.updateMany({where:{used:false,purpose:"invite",payload:{path:["member"],equals:target.id}},data:{used:true}});
    const result = await tx.accountSecurityToken.updateMany({ where: { schoolId: actor.schoolId, membershipId: target.id, purpose: "ACTIVATION", consumedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.authAuditLog.create({ data: { schoolId: actor.schoolId, actorMembershipId: actor.id, targetMembershipId: target.id, event: "ACTIVATION_REVOKED", outcome: "SUCCESS" } });
    return result.count;
  });
}
