import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { requireRole } from "@/features/authentication/services/authorization";
import { verifyPassword } from "@/features/authentication/services/password";
import { consumeLoginLimit } from "@/features/authentication/services/rate-limit";
import { schoolSettingsSchema } from "./settings-schema";

export async function updateSchoolSettings(input: unknown, password: string): Promise<void> {
  const actor = await requireRole("ADMIN");
  const parsed = schoolSettingsSchema.safeParse(input);
  if (!parsed.success) throw new Error("Check the school settings and try again.");
  const current = await getDb().school.findUnique({ where: { id: actor.schoolId }, select: { code: true } });
  if (!current) throw new Error("School is unavailable.");
  const codeChange = parsed.data.code !== current.code;
  let verifiedHash: string | undefined;
  if (codeChange) {
    if (!await consumeLoginLimit("school-code-confirm", actor.id, 5)) throw new Error("Too many attempts. Try again later.");
    const credential = await getDb().authCredential.findUnique({ where: { membershipId: actor.id } });
    if (!credential?.isActive || credential.sessionVersion !== actor.credential?.sessionVersion || !await verifyPassword(credential.passwordHash, password)) throw new Error("Password confirmation failed.");
    verifiedHash = credential.passwordHash;
  }
  try {
    await getDb().$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "School" WHERE "id" = ${actor.schoolId}::uuid FOR UPDATE`;
      const school = await tx.school.findUnique({ where: { id: actor.schoolId } });
      const admin = await tx.schoolMembership.findUnique({ where: { id: actor.id }, include: { user: true, credential: true, roles: true } });
      if (!school?.isActive || !admin || admin.schoolId !== school.id || admin.status !== "ACTIVE" || admin.user.status !== "ACTIVE" ||
          !admin.credential?.isActive || admin.credential.sessionVersion !== actor.credential?.sessionVersion || !admin.roles.some((r) => r.role === "ADMIN")) throw new Error("Access denied.");
      if (school.code !== current.code) throw new Error("School settings changed. Refresh and try again.");
      if (codeChange && (!verifiedHash || admin.credential.passwordHash !== verifiedHash)) throw new Error("Password confirmation failed.");
      const duplicate = await tx.school.findFirst({ where: { id: { not: school.id }, code: { equals: parsed.data.code, mode: "insensitive" } }, select: { id: true } });
      if (duplicate) throw new Error("That school code is already in use.");
      await tx.school.update({ where: { id: school.id }, data: parsed.data });
      await tx.authAuditLog.create({ data: { schoolId: school.id, actorMembershipId: actor.id, event: codeChange ? "SCHOOL_CODE_CHANGED" : "SCHOOL_SETTINGS_UPDATED", outcome: "SUCCESS", ...(codeChange ? { previousValue: school.code, newValue: parsed.data.code } : {}) } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new Error("That school code is already in use.");
    throw error;
  }
}
