import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Brand } from "@/components/brand";
import { getCurrentMembership } from "@/features/authentication/services/authorization";
import { AccountMenu } from "@/features/portal/account-menu";
import { SettingsForm } from "@/features/school/settings-form";
import { getDb } from "@/lib/db";

async function SchoolSettings() {
  const actor = await getCurrentMembership();
  if (!actor) redirect("/login");
  if (!actor.roles.some((role) => role.role === "ADMIN")) redirect("/unauthorized");
  const [school, user] = await Promise.all([
    getDb().school.findUniqueOrThrow({ where: { id: actor.schoolId }, select: { name: true, code: true, email: true, phone: true, address: true, city: true, country: true, timeZone: true, currency: true } }),
    getDb().user.findUniqueOrThrow({ where: { id: actor.userId }, select: { name: true } }),
  ]);
  const initial = { ...school, email: school.email ?? "", phone: school.phone ?? "", address: school.address ?? "", city: school.city ?? "", currency: school.currency.trim() };
  return <div className="min-h-screen bg-slate-50"><header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4 sm:px-8"><Brand/><AccountMenu name={user.name}/></div></header><main className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-12"><Link href="/admin" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-indigo-700"><ArrowLeft className="size-4"/> Principal portal</Link><p className="mt-8 text-xs font-semibold tracking-[0.16em] text-indigo-600 uppercase">Administration</p><h1 className="mt-3 text-3xl font-semibold tracking-tight">School settings</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500">Update your school’s details. Changing the school code requires your password and changes how members sign in with their school ID.</p><div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8"><SettingsForm initial={initial}/></div></main></div>;
}
export default function Page() { return <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading school settings…</div>}><SchoolSettings/></Suspense>; }
