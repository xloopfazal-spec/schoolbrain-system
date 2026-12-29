import type { PrismaClient } from "../src/generated/prisma/client";
import { newPasswordSchema } from "../src/features/authentication/schemas/credentials";
import { hashPassword } from "../src/features/authentication/services/password";

type Target = { schoolCode: string; loginId: string; role: "ADMIN" | "TEACHER" | "STUDENT" | "PARENT" };

/** Called by the guarded development CLI; does not create or activate credentials. */
export async function resetDevelopmentCredential(db: PrismaClient, target: Target, password: string): Promise<void> {
  if (!newPasswordSchema.safeParse(password).success) throw new Error("Password does not meet the policy.");
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    const found = await tx.schoolMembership.findFirst({ where: { school: { code: target.schoolCode }, schoolLoginId: target.loginId }, select: { id: true } });
    if (!found) throw new Error("Account is unavailable.");
    await tx.$queryRaw`SELECT "id" FROM "SchoolMembership" WHERE "id" = ${found.id}::uuid FOR UPDATE`;
    const membership = await tx.schoolMembership.findUnique({ where: { id: found.id }, include: { school: true, user: true, credential: true, roles: true } });
    if (!membership || membership.school.code !== target.schoolCode || membership.schoolLoginId !== target.loginId || !membership.school.isActive ||
        membership.status !== "ACTIVE" || membership.user.status !== "ACTIVE" || !membership.credential?.isActive ||
        !membership.roles.some((role) => role.role === target.role)) throw new Error("Account is unavailable.");
    const result = await tx.authCredential.updateMany({ where: { id: membership.credential.id, isActive: true, sessionVersion: membership.credential.sessionVersion }, data: { passwordHash, passwordChangedAt: new Date(), sessionVersion: { increment: 1 } } });
    if (result.count !== 1) throw new Error("Account changed during reset.");
    await tx.accountSecurityToken.updateMany({ where: { schoolId: membership.schoolId, membershipId: membership.id, consumedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.authAuditLog.create({ data: { schoolId: membership.schoolId, targetMembershipId: membership.id, event: "DEVELOPMENT_PASSWORD_RESET", outcome: "SUCCESS" } });
    await tx.authAuditLog.create({ data: { schoolId: membership.schoolId, targetMembershipId: membership.id, event: "SESSIONS_REVOKED", outcome: "SUCCESS" } });
  });
}
