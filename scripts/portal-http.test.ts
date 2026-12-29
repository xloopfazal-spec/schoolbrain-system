import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { assertDevelopmentDatabase } from "./db-target";
import { getDb } from "../src/lib/db";
import { hashPassword } from "../src/features/authentication/services/password";

test("four portal roles use authenticated server-side routing", { skip: process.env.AUTH_TEST_BASE_URL !== "http://localhost:3000" }, async () => {
  assertDevelopmentDatabase();
  assert.notEqual(process.env.NODE_ENV, "production");
  const secret = process.env.NEXTAUTH_SECRET;
  assert.ok(secret);
  const db = getDb(), base = "http://localhost:3000", schoolCode = `TEST-${randomUUID().toUpperCase()}`, password = randomBytes(32).toString("base64url");
  const rolePaths = { ADMIN: "admin", TEACHER: "teacher", STUDENT: "student", PARENT: "parent" } as const;
  const users: string[] = [], keys: string[] = [];
  let schoolId: string | undefined;
  try {
    const school = await db.school.create({ data: { name: "Synthetic Portal School", code: schoolCode } }); schoolId = school.id;
    const hash = await hashPassword(password);
    for (const [role, path] of Object.entries(rolePaths)) {
      const user = await db.user.create({ data: { name: `Synthetic ${role}` } }); users.push(user.id);
      const login = `TEST-${role}`;
      const membership = await db.schoolMembership.create({ data: { schoolId, userId: user.id, schoolLoginId: login, status: "ACTIVE", roles: { create: { role: role as keyof typeof rolePaths } } } });
      await db.authCredential.create({ data: { membershipId: membership.id, isActive: true, passwordHash: hash } });
      keys.push(createHmac("sha256", secret).update(JSON.stringify(["account", `${schoolCode}\0${login}`])).digest("hex"));
      const csrfResponse = await fetch(`${base}/api/auth/csrf`);
      const csrfCookie = csrfResponse.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
      const csrf = (await csrfResponse.json()) as { csrfToken: string };
      const loginResponse = await fetch(`${base}/api/auth/callback/credentials`, { method: "POST", redirect: "manual", headers: { cookie: csrfCookie, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ csrfToken: csrf.csrfToken, schoolCode, schoolLoginId: login, password, callbackUrl: base }) });
      const session = loginResponse.headers.getSetCookie().find((item) => /^(?:__Secure-)?next-auth\.session-token=/.test(item))?.split(";")[0];
      assert.ok(session, `Session cookie missing for ${role}.`);
      const root = await fetch(base, { headers: { cookie: session }, redirect: "manual" });
      const rootBody = await root.text();
      assert.ok(root.headers.get("location") === `/${path}` || rootBody.includes(`NEXT_REDIRECT;replace;/${path}`), `Incorrect root destination for ${role}.`);
      const portal = await fetch(`${base}/${path}`, { headers: { cookie: session } });
      const body = await portal.text();
      assert.ok(body.includes("Synthetic Portal School"), `${role} portal did not render authorized school.`);
      if (role === "ADMIN") {
        const accounts = await fetch(`${base}/admin/accounts`, { headers: { cookie: session } });
        assert.ok((await accounts.text()).includes("Account management"));
        const settings = await fetch(`${base}/admin/settings/school`, { headers: { cookie: session } });
        assert.ok((await settings.text()).includes("School settings"));
      }
      const signout = await fetch(`${base}/api/auth/signout`, { method: "POST", redirect: "manual", headers: { cookie: `${csrfCookie}; ${session}`, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ csrfToken: csrf.csrfToken, callbackUrl: base }) });
      assert.ok(signout.status >= 200 && signout.status < 400);
    }
  } finally {
    if (schoolId) {
      await db.authAuditLog.deleteMany({ where: { schoolId } });
      const memberships = await db.schoolMembership.findMany({ where: { schoolId }, select: { id: true } });
      await db.authCredential.deleteMany({ where: { membershipId: { in: memberships.map((item) => item.id) } } });
      await db.membershipRole.deleteMany({ where: { schoolId } });
      await db.schoolMembership.deleteMany({ where: { schoolId } });
      await db.school.deleteMany({ where: { id: schoolId } });
    }
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.loginRateLimit.deleteMany({ where: { key: { in: keys } } });
    await db.$disconnect();
  }
});
