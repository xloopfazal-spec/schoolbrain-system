import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { assertDevelopmentDatabase } from "./db-target";
import { getDb } from "../src/lib/db";
import { hashPassword } from "../src/features/authentication/services/password";
import { validateLogin } from "../src/features/authentication/services/login";
import { authOptions } from "../src/features/authentication/services/auth-options";
import { consumeLoginLimit, cleanupExpiredLoginLimits } from "../src/features/authentication/services/rate-limit";
import { getMembershipForSession, assertMembershipRole, assertMembershipSchool } from "../src/features/authentication/services/authorization";
import type { User } from "next-auth";

test("development login checks status, school, password and persistent rate limit", async (t) => {
  assertDevelopmentDatabase();
  assert.notEqual(process.env.NODE_ENV, "production");
  const secret = process.env.NEXTAUTH_SECRET;
  assert.ok(secret && secret.length >= 32);
  const prisma = getDb();
  const suffix = randomUUID().replaceAll("-", "").toUpperCase();
  const correlationId = randomUUID();
  const schoolCode = `TEST-${suffix}`;
  const userId = "TEST-001";
  const password = randomBytes(32).toString("base64url");
  const network = "198.51.100.20";
  const rateKey = (scope: string, value: string) => createHmac("sha256", secret).update(JSON.stringify([scope, value])).digest("hex");
  const accountKey = rateKey("account", `${schoolCode}\0${userId}`);
  const unknownKey = rateKey("account", `${schoolCode}\0UNKNOWN`);
  const wrongSchoolKey = rateKey("account", `OTHER-${suffix}\0${userId}`);
  const untrustedKey = rateKey("account", `${schoolCode}\0UNTRUSTED`);
  const fallbackKey = rateKey("network", "unavailable");
  const networkKey = rateKey("network", network);
  const concurrentKey = rateKey("isolated-test", suffix);
  const oldProxy = process.env.AUTH_TRUST_PROXY_IP;
  process.env.AUTH_TRUST_PROXY_IP = "true";
  let schoolId: string | undefined;
  let userKey: string | undefined;
  let membershipId: string | undefined;
  try {
    const attempts = await Promise.all(Array.from({ length: 12 }, () => consumeLoginLimit("isolated-test", suffix, 5)));
    assert.equal(attempts.filter(Boolean).length, 5);
    await prisma.loginRateLimit.update({ where: { key: concurrentKey }, data: { windowStart: new Date(Date.now() - 16 * 60000) } });
    assert.equal(await consumeLoginLimit("isolated-test", suffix, 5), true);
    const old = new Date(Date.now() - 25 * 3600000);
    await prisma.loginRateLimit.update({ where: { key: concurrentKey }, data: { windowStart: old, updatedAt: old } });
    assert.equal(await cleanupExpiredLoginLimits([concurrentKey]), 1);
    const school = await prisma.school.create({ data: { name: "Synthetic Test School", code: schoolCode } });
    schoolId = school.id;
    const user = await prisma.user.create({ data: { name: "Synthetic Test User", email: null } });
    userKey = user.id;
    const membership = await prisma.schoolMembership.create({ data: { schoolId, userId: userKey, schoolLoginId: userId, status: "ACTIVE", roles: { create: { role: "STUDENT" } } } });
    membershipId = membership.id;
    const input = { schoolCode, userId, password };
    const login = (value = input) => validateLogin(value, network, correlationId);
    const fallbackBefore = await prisma.loginRateLimit.findUnique({ where: { key: fallbackKey } });
    process.env.AUTH_TRUST_PROXY_IP = "false";
    assert.equal(await login({ ...input, userId: "UNTRUSTED" }), null);
    const fallbackAfter = await prisma.loginRateLimit.findUnique({ where: { key: fallbackKey } });
    assert.deepEqual(fallbackAfter, fallbackBefore);
    process.env.AUTH_TRUST_PROXY_IP = "true";
    assert.equal(await login(), null);
    await prisma.authCredential.create({ data: { membershipId, passwordHash: await hashPassword(password), isActive: true } });
    assert.equal((await login())?.membershipId, membershipId);
    assert.equal(await login({ ...input, password: `${password}!` }), null);
    assert.equal(await login({ ...input, schoolCode: `OTHER-${suffix}` }), null);
    assert.equal(await login({ ...input, userId: "UNKNOWN" }), null);
    await prisma.school.update({ where: { id: schoolId }, data: { isActive: false } });
    assert.equal(await login(), null);
    await prisma.school.update({ where: { id: schoolId }, data: { isActive: true } });
    await prisma.user.update({ where: { id: userKey }, data: { status: "SUSPENDED" } });
    assert.equal(await login(), null);
    await prisma.user.update({ where: { id: userKey }, data: { status: "INACTIVE" } });
    assert.equal(await login(), null);
    await prisma.user.update({ where: { id: userKey }, data: { status: "ACTIVE" } });
    await prisma.schoolMembership.update({ where: { id: membershipId }, data: { status: "PENDING" } });
    assert.equal(await login(), null);
    await prisma.schoolMembership.update({ where: { id: membershipId }, data: { status: "INACTIVE" } });
    assert.equal(await login(), null);
    await prisma.schoolMembership.update({ where: { id: membershipId }, data: { status: "SUSPENDED" } });
    assert.equal(await login(), null);
    await prisma.schoolMembership.update({ where: { id: membershipId }, data: { status: "ACTIVE" } });
    await prisma.authCredential.update({ where: { membershipId }, data: { isActive: false } });
    assert.equal(await login(), null);
    await prisma.authCredential.update({ where: { membershipId }, data: { isActive: true } });
    assert.equal(await login(), null); // The eleventh account attempt is blocked.
    await prisma.loginRateLimit.deleteMany({ where: { key: accountKey } });
    assert.equal((await login())?.membershipId, membershipId);

    const jwt = authOptions.callbacks?.jwt;
    const logout = authOptions.events?.signOut;
    assert.ok(jwt && logout);
    const authenticatedUser = { id: userKey, membershipId, sessionVersion: 0 };
    const token = await jwt({ token: { sub: userKey }, user: authenticatedUser, account: null });
    assert.equal(token.membershipId, membershipId);
    const sessionUser = { name: null, id: userKey, membershipId, sessionVersion: 0 };
    const session = { expires: new Date(Date.now() + 60000).toISOString(), user: sessionUser };
    assert.equal(await getMembershipForSession(null), null);
    assert.equal(await getMembershipForSession({ expires: session.expires }), null);
    assert.equal(await getMembershipForSession({ ...session, expires: new Date(Date.now() - 1000).toISOString() }), null);
    const staleUser = { ...sessionUser, sessionVersion: 17 };
    assert.equal(await getMembershipForSession({ ...session, user: staleUser }), null);
    const resolved = await getMembershipForSession(session);
    assert.ok(resolved);
    assert.doesNotThrow(() => assertMembershipRole(resolved, "STUDENT"));
    assert.throws(() => assertMembershipRole(resolved, "ADMIN"));
    assert.doesNotThrow(() => assertMembershipSchool(resolved, schoolId!));
    assert.throws(() => assertMembershipSchool(resolved, randomUUID()));
    const expired = await jwt({ token: { ...token, authenticatedAt: Math.floor(Date.now() / 1000) - 9 * 3600 }, user: undefined as unknown as User, account: null });
    assert.equal(expired.membershipId, undefined);
    const idle = await jwt({ token: { ...token, lastActivity: Math.floor(Date.now() / 1000) - 1801 }, user: undefined as unknown as User, account: null });
    assert.equal(idle.membershipId, undefined);
    await prisma.user.update({ where: { id: userKey }, data: { status: "SUSPENDED" } });
    assert.equal(await getMembershipForSession(session), null);
    const suspended = await jwt({ token: { ...token }, user: undefined as unknown as User, account: null });
    assert.equal(suspended.membershipId, undefined);
    await prisma.user.update({ where: { id: userKey }, data: { status: "ACTIVE" } });
    const replacement = randomBytes(32).toString("base64url");
    await prisma.authCredential.update({ where: { membershipId }, data: { passwordHash: await hashPassword(replacement), sessionVersion: { increment: 1 } } });
    const afterPasswordChange = await jwt({ token: { ...token }, user: undefined as unknown as User, account: null });
    assert.equal(afterPasswordChange.membershipId, undefined);
    assert.equal(await login(), null);
    const refreshed = await login({ ...input, password: replacement });
    assert.equal(refreshed?.membershipId, membershipId);
    const nextToken = await jwt({ token: { sub: userKey }, user: refreshed!, account: null });
    await logout({ token: nextToken, session: { expires: new Date().toISOString() } });
    const revoked = await jwt({ token: { ...nextToken }, user: undefined as unknown as User, account: null });
    assert.equal(revoked.membershipId, undefined);

    await t.test("local HTTP cookies, CSRF and logout", { skip: process.env.AUTH_TEST_BASE_URL !== "http://localhost:3000" }, async () => {
      const base = "http://localhost:3000";
      const csrfResponse = await fetch(`${base}/api/auth/csrf`);
      assert.equal(csrfResponse.status, 200);
      const csrfCookie = csrfResponse.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
      const csrf = (await csrfResponse.json()) as { csrfToken: string };
      const noCsrf = await fetch(`${base}/api/auth/callback/credentials`, {
        method: "POST", redirect: "manual", headers: { cookie: csrfCookie, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ schoolCode, schoolLoginId: userId, password: replacement, callbackUrl: base }),
      });
      assert.equal(noCsrf.headers.getSetCookie().some((value) => /^(?:__Secure-)?next-auth\.session-token=/.test(value)), false);
      const invalidLogin = await fetch(`${base}/api/auth/callback/credentials`, {
        method: "POST", redirect: "manual", headers: { cookie: csrfCookie, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ csrfToken: csrf.csrfToken, schoolCode, schoolLoginId: userId, password: `${replacement}!`, callbackUrl: base }),
      });
      assert.equal(invalidLogin.headers.getSetCookie().some((value) => /^(?:__Secure-)?next-auth\.session-token=/.test(value)), false);
      const response = await fetch(`${base}/api/auth/callback/credentials`, {
        method: "POST", redirect: "manual", headers: { cookie: csrfCookie, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ csrfToken: csrf.csrfToken, schoolCode, schoolLoginId: userId, password: replacement, callbackUrl: base }),
      });
      const cookieHeader = response.headers.getSetCookie().find((value) => /^(?:__Secure-)?next-auth\.session-token=/.test(value));
      const location = response.headers.get("location");
      const errorCode = location ? new URL(location, base).searchParams.get("error") : null;
      assert.ok(cookieHeader, `Expected a session cookie after credential login (HTTP ${response.status}, auth error ${errorCode ?? "none"}).`);
      assert.match(cookieHeader, /;\s*httponly(?:;|$)/i);
      assert.match(cookieHeader, /;\s*samesite=lax(?:;|$)/i);
      const sessionCookie = cookieHeader.split(";")[0];
      const sessionResponse = await fetch(`${base}/api/auth/session`, { headers: { cookie: sessionCookie } });
      const sessionBody = (await sessionResponse.json()) as { user?: { membershipId?: string } };
      assert.equal(sessionBody.user?.membershipId, membershipId);
      const portalResponse = await fetch(`${base}/student`, { headers: { cookie: sessionCookie } });
      const portalHtml = await portalResponse.text();
      assert.equal(portalResponse.ok, true);
      assert.ok(portalHtml.includes("Synthetic Test School"), `Student portal did not render school; login redirect: ${portalHtml.includes("NEXT_REDIRECT;replace;/login")}, server error: ${portalHtml.includes("NEXT_HTTP_ERROR_FALLBACK") || portalHtml.includes("Internal Server Error")}.`);
      const deniedResponse = await fetch(`${base}/admin/accounts`, { headers: { cookie: sessionCookie }, redirect: "manual" });
      const deniedHtml = await deniedResponse.text();
      assert.ok(deniedResponse.headers.get("location") === "/unauthorized" || deniedHtml.includes("NEXT_REDIRECT;replace;/unauthorized"));
      assert.equal(deniedHtml.includes("Account management"), false);
      const forbiddenSettings = await fetch(`${base}/admin/settings/school`, { headers: { cookie: sessionCookie }, redirect: "manual" });
      const settingsHtml = await forbiddenSettings.text();
      assert.ok(forbiddenSettings.headers.get("location") === "/unauthorized" || settingsHtml.includes("NEXT_REDIRECT;replace;/unauthorized"));
      assert.equal(settingsHtml.includes("School settings saved"), false);
      const signOut = await fetch(`${base}/api/auth/signout`, {
        method: "POST", redirect: "manual", headers: { cookie: `${csrfCookie}; ${sessionCookie}`, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ csrfToken: csrf.csrfToken, callbackUrl: base }),
      });
      assert.ok(signOut.status >= 200 && signOut.status < 400);
      const oldSession = await fetch(`${base}/api/auth/session`, { headers: { cookie: sessionCookie } });
      const oldBody = (await oldSession.json()) as { user?: { membershipId?: string } } | null;
      assert.equal(oldBody?.user?.membershipId, undefined);
      const afterLogout = await fetch(`${base}/student`, { headers: { cookie: sessionCookie }, redirect: "manual" });
      const afterLogoutHtml = await afterLogout.text();
      assert.ok(afterLogout.headers.get("location") === "/login" || afterLogoutHtml.includes("NEXT_REDIRECT;replace;/login"));
      assert.equal(afterLogoutHtml.includes("Synthetic Test School"), false);
    });
  } finally {
    await prisma.authAuditLog.deleteMany({ where: { OR: [{ correlationId }, ...(schoolId ? [{ schoolId }] : [])] } });
    if (membershipId) {
      await prisma.authCredential.deleteMany({ where: { membershipId } });
      await prisma.membershipRole.deleteMany({ where: { membershipId } });
      await prisma.schoolMembership.deleteMany({ where: { id: membershipId } });
    }
    if (userKey) await prisma.user.deleteMany({ where: { id: userKey } });
    if (schoolId) await prisma.school.deleteMany({ where: { id: schoolId } });
    await prisma.loginRateLimit.deleteMany({ where: { key: { in: [accountKey, unknownKey, wrongSchoolKey, untrustedKey, networkKey, concurrentKey] } } });
    if (oldProxy === undefined) delete process.env.AUTH_TRUST_PROXY_IP; else process.env.AUTH_TRUST_PROXY_IP = oldProxy;
    await prisma.$disconnect();
  }
});
