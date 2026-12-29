import "server-only";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { getDb } from "@/lib/db";
import { validateLogin } from "./login";
import { validateEmailLogin } from "./email-login";
import { validateUnifiedLogin } from "./unified-login";

const absoluteSeconds = 8 * 60 * 60;
const idleSeconds = 30 * 60;

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: "jwt", maxAge: absoluteSeconds },
  providers: [CredentialsProvider({
    credentials: { schoolCode: { label: "School code" }, schoolLoginId: { label: "User ID" }, password: { label: "Password", type: "password" } },
    async authorize(credentials, request) {
      try {
        return await validateLogin({ schoolCode: credentials?.schoolCode, userId: credentials?.schoolLoginId, password: credentials?.password }, request.headers?.["x-forwarded-for"] as string | undefined);
      } catch {
        // Do not return database or infrastructure error details to the client.
        return null;
      }
    },
  }), CredentialsProvider({
    id: "email-credentials",
    name: "Email",
    credentials: { email: { label: "Email", type: "email" }, password: { label: "Password", type: "password" }, schoolCode: { label: "School code" } },
    async authorize(credentials, request) {
      try { return await validateEmailLogin(credentials, request.headers?.["x-forwarded-for"] as string | undefined); }
      catch { return null; }
    },
  }), CredentialsProvider({
    id: "unified-credentials",
    name: "School account",
    credentials: { identifier: { label: "Email or user ID" }, password: { label: "Password", type: "password" }, schoolCode: { label: "School code" } },
    async authorize(credentials, request) {
      try { return await validateUnifiedLogin(credentials, request.headers?.["x-forwarded-for"] as string | undefined); }
      catch (error) { if(error instanceof Error && error.message==="SchoolContextRequired") throw error; return null; }
    },
  })],
  callbacks: {
    async jwt({ token, user }) {
      const now = Math.floor(Date.now() / 1000);
      if (user) {
        const authenticated = user as typeof user & { membershipId: string; sessionVersion: number };
        token.membershipId = authenticated.membershipId;
        token.sessionVersion = authenticated.sessionVersion;
        token.authenticatedAt = now;
        token.lastActivity = now;
      }
      if (typeof token.membershipId !== "string" || typeof token.sessionVersion !== "number" ||
          typeof token.authenticatedAt !== "number" || typeof token.lastActivity !== "number" ||
          now - token.authenticatedAt >= absoluteSeconds || now - token.lastActivity >= idleSeconds) return {};
      const membership = await getDb().schoolMembership.findUnique({
        where: { id: token.membershipId },
        select: { userId: true, status: true, school: { select: { isActive: true } }, user: { select: { status: true } }, credential: { select: { isActive: true, sessionVersion: true } }, roles: { select: { role: true } } },
      });
      if (!membership || membership.userId !== token.sub || membership.status !== "ACTIVE" || !membership.school.isActive ||
          membership.user.status !== "ACTIVE" || !membership.credential?.isActive ||
          membership.credential.sessionVersion !== token.sessionVersion || membership.roles.length === 0) return {};
      token.lastActivity = now;
      return token;
    },
    async session({ session, token }) {
      if (typeof token.membershipId !== "string" || typeof token.sub !== "string" || typeof token.sessionVersion !== "number" || typeof token.authenticatedAt !== "number" || typeof token.lastActivity !== "number") return { expires: session.expires };
      const validUntil = Math.min(token.authenticatedAt + absoluteSeconds, token.lastActivity + idleSeconds, typeof token.exp === "number" ? token.exp : Infinity) * 1000;
      const identity = { name: null, id: token.sub, membershipId: token.membershipId, sessionVersion: token.sessionVersion, validUntil };
      return { expires: session.expires, user: identity };
    },
  },
  events: {
    async signOut(message) {
      if ("token" in message && typeof message.token?.membershipId === "string" && typeof message.token.sessionVersion === "number") {
        const membershipId = message.token.membershipId;
        const version = message.token.sessionVersion;
        await getDb().$transaction(async (tx) => {
          const member = await tx.schoolMembership.findUnique({ where: { id: membershipId }, select: { schoolId: true } });
          const changed = await tx.authCredential.updateMany({ where: { membershipId, sessionVersion: version }, data: { sessionVersion: { increment: 1 } } });
          if (changed.count && member) {
            await tx.authAuditLog.create({ data: { schoolId: member.schoolId, actorMembershipId: membershipId, targetMembershipId: membershipId, event: "LOGOUT_AND_SESSIONS_REVOKED", outcome: "SUCCESS" } });
          }
        });
      }
    },
  },
};
