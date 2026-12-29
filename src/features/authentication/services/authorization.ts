import "server-only";
import { getServerSession } from "next-auth";
import type { Session } from "next-auth";
import { getDb } from "@/lib/db";
import { ROLE_DASHBOARDS, type UserRole } from "@/config/roles";
import { authOptions } from "./auth-options";

export async function getMembershipForSession(session: Session | null) {
  const identity = session?.user as { id?: string; membershipId?: string; sessionVersion?: number; validUntil?: number } | undefined;
  const frameworkExpiry = session?.expires ? Date.parse(session.expires) : NaN;
  const expiry = Number.isFinite(frameworkExpiry) ? Math.min(frameworkExpiry, identity?.validUntil ?? Infinity) : identity?.validUntil ?? NaN;
  if (!identity?.id || !identity.membershipId || !Number.isSafeInteger(identity.sessionVersion) || !Number.isFinite(expiry) || expiry <= Date.now()) return null;
  const membership = await getDb().schoolMembership.findUnique({
    where: { id: identity.membershipId },
    select: { id: true, schoolId: true, userId: true, status: true, school: { select: { isActive: true } }, user: { select: { status: true } }, credential: { select: { isActive: true, sessionVersion: true } }, roles: { select: { role: true } } },
  });
  if (!membership || membership.userId !== identity.id || membership.status !== "ACTIVE" || !membership.school.isActive ||
      membership.user.status !== "ACTIVE" || !membership.credential?.isActive || membership.credential.sessionVersion !== identity.sessionVersion || membership.roles.length === 0) return null;
  return membership;
}

export async function getCurrentMembership() {
  return getMembershipForSession(await getServerSession(authOptions));
}

type Membership = NonNullable<Awaited<ReturnType<typeof getCurrentMembership>>>;
export function assertMembershipRole(membership: Membership, role: UserRole): void {
  if (!membership.roles.some((entry) => entry.role === role)) throw new Error("Access denied.");
}
export function assertMembershipSchool(membership: Membership, schoolId: string): void {
  if (membership.schoolId !== schoolId) throw new Error("Access denied.");
}

export async function requireAuthentication() {
  const membership = await getCurrentMembership();
  if (!membership) throw new Error("Authentication required.");
  return membership;
}

export async function requireRole(role: UserRole) {
  const membership = await requireAuthentication();
  assertMembershipRole(membership, role);
  return membership;
}

export async function requireSchoolAccess(schoolId: string) {
  const membership = await requireAuthentication();
  assertMembershipSchool(membership, schoolId);
  return membership;
}

export async function getAuthorizedDashboard() {
  const membership = await requireAuthentication();
  const priority: UserRole[] = ["ADMIN", "TEACHER", "STUDENT", "PARENT"];
  const role = priority.find((candidate) => membership.roles.some((entry) => entry.role === candidate));
  if (!role) throw new Error("Access denied.");
  return ROLE_DASHBOARDS[role];
}
