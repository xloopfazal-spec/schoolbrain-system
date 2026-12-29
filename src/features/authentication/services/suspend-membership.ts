import "server-only";
import { getDb } from "@/lib/db";
import { requireRole } from "./authorization";

/** Caller must independently verify the administrator's reason and identity. */
export async function suspendMembership(targetMembershipId: string): Promise<void> {
  const actor = await requireRole("ADMIN");
  await getDb().$transaction(async (tx) => {
    // Serialize school administration so concurrent suspensions cannot remove all administrators.
    await tx.$queryRaw`SELECT "id" FROM "School" WHERE "id" = ${actor.schoolId}::uuid FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "SchoolMembership" WHERE "id" = ${targetMembershipId}::uuid AND "schoolId" = ${actor.schoolId}::uuid FOR UPDATE`;
    const admin = await tx.schoolMembership.findUnique({ where: { id: actor.id }, include: { school: true, user: true, credential: true, roles: true } });
    const target = await tx.schoolMembership.findUnique({ where: { id: targetMembershipId }, include: { roles: true, user: true, credential: true } });
    if (!admin || admin.schoolId !== actor.schoolId || admin.status !== "ACTIVE" || !admin.school.isActive ||
        admin.user.status !== "ACTIVE" || !admin.credential?.isActive || admin.credential.sessionVersion !== actor.credential?.sessionVersion ||
        !admin.roles.some((role) => role.role === "ADMIN") || !target || target.schoolId !== actor.schoolId) throw new Error("Request denied.");
    if (target.status === "ACTIVE" && target.user.status === "ACTIVE" && target.credential?.isActive && target.roles.some((role) => role.role === "ADMIN")) {
      const activeAdmins = await tx.schoolMembership.count({ where: { schoolId: actor.schoolId, status: "ACTIVE", user: { status: "ACTIVE" }, credential: { isActive: true }, roles: { some: { role: "ADMIN" } } } });
      if (activeAdmins <= 1) throw new Error("Cannot suspend the last active administrator.");
    }
    await tx.schoolMembership.update({ where: { id: target.id }, data: { status: "SUSPENDED" } });
    await tx.authCredential.updateMany({ where: { membershipId: target.id }, data: { sessionVersion: { increment: 1 } } });
    await tx.emailChallenge.updateMany({where:{used:false,payload:{path:["member"],equals:target.id}},data:{used:true}});
    await tx.accountSecurityToken.updateMany({ where: { membershipId: target.id, consumedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.authAuditLog.create({ data: { schoolId: actor.schoolId, actorMembershipId: actor.id, targetMembershipId: target.id, event: "MEMBERSHIP_SUSPENDED_AND_SESSIONS_REVOKED", outcome: "SUCCESS" } });
  });
}

export async function reactivateMembership(targetMembershipId: string): Promise<void> {
  const actor = await requireRole("ADMIN");
  await getDb().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "School" WHERE "id" = ${actor.schoolId}::uuid FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "SchoolMembership" WHERE "id" = ${targetMembershipId}::uuid AND "schoolId" = ${actor.schoolId}::uuid FOR UPDATE`;
    const admin = await tx.schoolMembership.findUnique({ where: { id: actor.id }, include: { school: true, user: true, credential: true, roles: true } });
    const target = await tx.schoolMembership.findUnique({ where: { id: targetMembershipId }, include: { user: true } });
    if (!admin || admin.schoolId !== actor.schoolId || admin.status !== "ACTIVE" || !admin.school.isActive || admin.user.status !== "ACTIVE" ||
        !admin.credential?.isActive || admin.credential.sessionVersion !== actor.credential?.sessionVersion || !admin.roles.some((role) => role.role === "ADMIN") ||
        !target || target.schoolId !== actor.schoolId || target.user.status !== "ACTIVE" || !["SUSPENDED", "INACTIVE"].includes(target.status)) throw new Error("Request denied.");
    await tx.schoolMembership.update({ where: { id: target.id }, data: { status: "ACTIVE" } });
    await tx.authAuditLog.create({ data: { schoolId: actor.schoolId, actorMembershipId: actor.id, targetMembershipId: target.id, event: "MEMBERSHIP_REACTIVATED", outcome: "SUCCESS" } });
  });
}
