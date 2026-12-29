import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { assertDevelopmentDatabase } from "./db-target";
import { getDb } from "../src/lib/db";
import { consumeAccountToken } from "../src/features/authentication/services/account-tokens";
import { verifyPassword } from "../src/features/authentication/services/password";

test("account token consumption is purpose-bound, single use and revokes old credentials", async () => {
  assertDevelopmentDatabase();
  assert.notEqual(process.env.NODE_ENV, "production");
  const secret = process.env.NEXTAUTH_SECRET;
  assert.ok(secret);
  const db = getDb();
  let schoolId: string | undefined, adminUserId: string | undefined, studentUserId: string | undefined;
  let adminId: string | undefined, studentId: string | undefined;
  const limitKeys: string[] = [];
  const password = randomBytes(32).toString("base64url");
  const replacement = randomBytes(32).toString("base64url");
  try {
    const school = await db.school.create({ data: { name: "Synthetic Security School", code: `TEST-${randomUUID()}` } });
    schoolId = school.id;
    const adminUser = await db.user.create({ data: { name: "Synthetic Admin" } });
    adminUserId = adminUser.id;
    const studentUser = await db.user.create({ data: { name: "Synthetic Student" } });
    studentUserId = studentUser.id;
    const admin = await db.schoolMembership.create({ data: { schoolId, userId: adminUserId, schoolLoginId: "ADM-TEST", status: "ACTIVE", roles: { create: { role: "ADMIN" } } } });
    adminId = admin.id;
    const student = await db.schoolMembership.create({ data: { schoolId, userId: studentUserId, schoolLoginId: "STU-TEST", status: "PENDING", roles: { create: { role: "STUDENT" } } } });
    studentId = student.id;
    async function createToken(purpose: "ACTIVATION" | "PASSWORD_RESET", expiresAt = new Date(Date.now() + 60000)) {
      const raw = randomBytes(32).toString("base64url");
      const tokenHash = createHash("sha256").update(raw).digest("hex");
      limitKeys.push(createHmac("sha256", secret!).update(JSON.stringify(["security-token", tokenHash])).digest("hex"));
      await db.accountSecurityToken.create({ data: { schoolId: schoolId!, membershipId: studentId!, issuedById: adminId!, purpose, tokenHash, expiresAt } });
      return raw;
    }
    const expired = await createToken("ACTIVATION", new Date(Date.now() - 1000));
    await assert.rejects(consumeAccountToken(expired, "ACTIVATION", password));
    const activation = await createToken("ACTIVATION");
    await assert.rejects(consumeAccountToken(activation, "PASSWORD_RESET", password));
    await db.schoolMembership.update({ where: { id: studentId }, data: { status: "ACTIVE" } });
    const concurrent = await Promise.allSettled([consumeAccountToken(activation, "ACTIVATION", password), consumeAccountToken(activation, "ACTIVATION", password)]);
    assert.equal(concurrent.filter((result) => result.status === "fulfilled").length, 1);
    await assert.rejects(consumeAccountToken(activation, "ACTIVATION", password));
    const activated = await db.schoolMembership.findUniqueOrThrow({ where: { id: studentId }, include: { credential: true } });
    assert.equal(activated.status, "ACTIVE");
    assert.ok(activated.credential && await verifyPassword(activated.credential.passwordHash, password));
    const oldVersion = activated.credential.sessionVersion;
    const expiredReset = await createToken("PASSWORD_RESET", new Date(Date.now() - 1000));
    await assert.rejects(consumeAccountToken(expiredReset, "PASSWORD_RESET", replacement));
    const replacedToken = await createToken("PASSWORD_RESET");
    const reset = await createToken("PASSWORD_RESET");
    await consumeAccountToken(reset, "PASSWORD_RESET", replacement);
    await assert.rejects(consumeAccountToken(reset, "PASSWORD_RESET", replacement));
    await assert.rejects(consumeAccountToken(replacedToken, "PASSWORD_RESET", replacement));
    const changed = await db.authCredential.findUniqueOrThrow({ where: { membershipId: studentId } });
    assert.equal(changed.sessionVersion, oldVersion + 1);
    assert.equal(await verifyPassword(changed.passwordHash, password), false);
    assert.equal(await verifyPassword(changed.passwordHash, replacement), true);
    const audits = await db.authAuditLog.findMany({ where: { schoolId } });
    assert.ok(audits.some((event) => event.event === "ACTIVATION_COMPLETED"));
    assert.ok(audits.some((event) => event.event === "PASSWORD_RESET_COMPLETED"));
    const auditText = JSON.stringify(audits);
    for (const sensitive of [password, replacement, activation, reset, changed.passwordHash]) assert.equal(auditText.includes(sensitive), false);
  } finally {
    if (schoolId) {
      await db.authAuditLog.deleteMany({ where: { schoolId } });
      await db.accountSecurityToken.deleteMany({ where: { schoolId } });
      if (studentId) await db.authCredential.deleteMany({ where: { membershipId: studentId } });
      await db.membershipRole.deleteMany({ where: { schoolId } });
      await db.schoolMembership.deleteMany({ where: { schoolId } });
      await db.school.deleteMany({ where: { id: schoolId } });
    }
    if (adminUserId || studentUserId) await db.user.deleteMany({ where: { id: { in: [adminUserId, studentUserId].filter((id): id is string => !!id) } } });
    await db.loginRateLimit.deleteMany({ where: { key: { in: limitKeys } } });
    await db.$disconnect();
  }
});
