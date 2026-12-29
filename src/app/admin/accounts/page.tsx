import {ProvisionForm} from "@/features/portal/provision-form";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/brand";
import { getCurrentMembership } from "@/features/authentication/services/authorization";
import { getDb } from "@/lib/db";
import { AccountsList } from "@/features/portal/accounts-list";
import { AccountMenu } from "@/features/portal/account-menu";

async function AccountManagement() {
  const member = await getCurrentMembership();
  if (!member) redirect("/login");
  if (!member.roles.some((item) => item.role === "ADMIN")) redirect("/unauthorized");
  const [school, user, memberships] = await Promise.all([
    getDb().school.findUniqueOrThrow({ where: { id: member.schoolId }, select: { name: true } }),
    getDb().user.findUniqueOrThrow({ where: { id: member.userId }, select: { name: true } }),
    getDb().schoolMembership.findMany({ where: { schoolId: member.schoolId }, select: { id: true, schoolLoginId: true, status: true, user: { select: { name: true, status: true } }, roles: { select: { role: true } }, credential: { select: { isActive: true } } }, orderBy: { user: { name: "asc" } } }),
  ]);
  const accounts = memberships.map((item) => ({ id: item.id, name: item.user.name, userStatus: item.user.status, login: item.schoolLoginId ?? "No user ID", status: item.status, roles: item.roles.map((r) => r.role), credential: item.credential ? item.credential.isActive ? "active" as const : "disabled" as const : "none" as const }));
  return <div className="min-h-screen bg-slate-50"><header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8"><Brand/><AccountMenu name={user.name}/></div></header><main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12"><Link href="/admin" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-indigo-700"><ArrowLeft className="size-4"/> Principal portal</Link><p className="mt-8 text-xs font-semibold tracking-[0.16em] text-indigo-600 uppercase">{school.name}</p><h1 className="mt-3 text-3xl font-semibold tracking-tight">Account management</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500">Find a school account and issue a one-time code after verifying the person’s identity. Passwords are always chosen privately by the account holder.</p><div className="mt-8"><ProvisionForm/><AccountsList accounts={accounts}/></div></main></div>;
}
export default function AccountsPage() { return <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading accounts…</div>}><AccountManagement/></Suspense>; }
