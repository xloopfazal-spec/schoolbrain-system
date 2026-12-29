import "server-only";
import { getDb } from "@/lib/db";
import { newPasswordSchema } from "../schemas/credentials";
import { hashPassword, verifyPassword } from "./password";
import { requireAuthentication } from "./authorization";

export async function changePassword(currentPassword: string, replacement: string): Promise<void> {
  const membership = await requireAuthentication();
  const parsed = newPasswordSchema.safeParse(replacement);
  if (!parsed.success) throw new Error("Password does not meet the policy.");
  const credential = await getDb().authCredential.findUnique({ where: { membershipId: membership.id } });
  if (!credential?.isActive || !(await verifyPassword(credential.passwordHash, currentPassword))) throw new Error("Password change failed.");
  const passwordHash = await hashPassword(parsed.data);
  // Compare the observed version/hash to reject concurrent changes and revocations.
  await getDb().$transaction(async (tx) => {
    const result = await tx.authCredential.updateMany({
      where: { id: credential.id, isActive: true, sessionVersion: credential.sessionVersion, passwordHash: credential.passwordHash },
      data: { passwordHash, passwordChangedAt: new Date(), sessionVersion: { increment: 1 } },
    });
    if (result.count !== 1) throw new Error("Password change failed.");
    await tx.authAuditLog.create({ data: { schoolId: membership.schoolId, actorMembershipId: membership.id, targetMembershipId: membership.id, event: "PASSWORD_CHANGED", outcome: "SUCCESS" } });
    await tx.authAuditLog.create({ data: { schoolId: membership.schoolId, actorMembershipId: membership.id, targetMembershipId: membership.id, event: "SESSIONS_REVOKED", outcome: "SUCCESS" } });
  });
}
