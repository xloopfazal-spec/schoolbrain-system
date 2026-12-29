"use client";
import { useActionState, useState, useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { submitAccountToken } from "../actions/account-action";

export function AccountForm({ purpose }: { purpose: "ACTIVATION" | "PASSWORD_RESET" }) {
  const [state, action, pending] = useActionState(submitAccountToken.bind(null, purpose), { success: false, message: "" });
  const [show, setShow] = useState(false);
  const token=useRef<HTMLInputElement>(null);
  useEffect(()=>{if(location.hash && token.current){token.current.value=location.hash.slice(1);history.replaceState(history.state,"",location.pathname)}},[]);
  const activation = purpose === "ACTIVATION";
  const input = "h-12 w-full rounded-lg border border-slate-300 px-4 text-sm focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100";
  return <div><Link href="/login" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-indigo-700"><ArrowLeft className="size-4"/> Back to sign in</Link>
    <p className="mt-10 text-xs font-semibold tracking-[0.18em] text-indigo-600 uppercase">Secure account access</p><h1 className="mt-3 text-3xl font-semibold tracking-tight">{activation ? "Activate your account" : "Reset your password"}</h1><p className="mt-3 text-sm leading-6 text-slate-500">{activation ? "Choose a private password to activate your account." : "Choose a new password to complete recovery."}</p>
    {state.success ? <div role="status" className="mt-8 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-800"><CheckCircle2 className="mb-3 size-6"/><p>{state.message}</p><Link href="/login" className="mt-4 inline-block font-semibold underline">Return to sign in</Link></div> : <form action={action} className="mt-8 space-y-5">
      {state.message && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{state.message}</p>}
      <input name="token" type="hidden" ref={token}/>
      <div><label htmlFor="new-password" className="mb-2 block text-sm font-medium text-slate-700">New password</label><div className="relative"><input id="new-password" name="password" type={show ? "text" : "password"} autoComplete="new-password" required className={`${input} pr-12`} aria-describedby="password-help"/><button type="button" aria-label={show ? "Hide passwords" : "Show passwords"} aria-pressed={show} onClick={()=>setShow(!show)} className="absolute right-0 top-0 flex size-12 items-center justify-center text-slate-500 focus-visible:outline-2 focus-visible:outline-indigo-600">{show ? <EyeOff className="size-5"/> : <Eye className="size-5"/>}</button></div><p id="password-help" className="mt-2 text-xs leading-5 text-slate-500">Use 15–256 characters. Spaces and passphrases are welcome.</p></div>
      <div><label htmlFor="confirm-password" className="mb-2 block text-sm font-medium text-slate-700">Confirm password</label><input id="confirm-password" name="confirmation" type={show ? "text" : "password"} autoComplete="new-password" required className={input}/></div>
      <button disabled={pending} className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60">{pending && <LoaderCircle className="size-4 animate-spin"/>}{pending ? "Please wait…" : activation ? "Activate account" : "Update password"}</button>
    </form>}</div>;
}
