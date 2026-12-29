import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentMembership } from "@/features/authentication/services/authorization";
import { ROLE_DASHBOARDS, type UserRole } from "@/config/roles";

async function Entry() {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  const role = (["ADMIN", "TEACHER", "STUDENT", "PARENT"] as UserRole[]).find((r) => membership.roles.some((item) => item.role === r));
  return redirect(role ? ROLE_DASHBOARDS[role] : "/unauthorized");
}
export default function HomePage() {
  return <Suspense fallback={<div className="p-8 text-slate-600">Loading SchoolBrain AI…</div>}><Entry /></Suspense>;
}
