"use client";
import { useState } from "react";
import { signOut } from "next-auth/react";
import { ChevronDown, LogOut } from "lucide-react";
export function AccountMenu({ name }: { name: string }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return <div className="relative"><button type="button" onClick={()=>setOpen(!open)} aria-expanded={open} className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-indigo-600"><span className="flex size-8 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">{name.slice(0,1).toUpperCase()}</span><span className="hidden max-w-36 truncate sm:block">{name}</span><ChevronDown className="size-4"/></button>{open && <div className="absolute right-0 z-20 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg"><p className="px-3 py-2 text-xs leading-5 text-slate-500">Signing out ends all sessions for this school account.</p>{error && <p role="alert" className="px-3 text-xs text-red-700">Unable to sign out. Please try again.</p>}<button disabled={busy} onClick={async()=>{setBusy(true); setError(false); try { await signOut({ callbackUrl: "/login" }); } catch { setBusy(false); setError(true); }}} className="flex w-full items-center gap-2 rounded-lg px-3 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"><LogOut className="size-4"/>{busy ? "Signing out…" : "Sign out"}</button></div>}</div>;
}
