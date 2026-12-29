"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { Eye, EyeOff, LoaderCircle, LockKeyhole, School, UserRound, ArrowRight } from "lucide-react";
import { loginCredentialsSchema } from "../schemas/credentials";

const inputClass = "h-12 w-full rounded-lg border border-slate-300 bg-white pl-11 pr-12 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100";
export function LoginForm() {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState({ schoolCode: "", userId: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const parsed = loginCredentialsSchema.safeParse(fields);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] = "Please enter this field.";
      setErrors(next); return;
    }
    setErrors({}); setBusy(true);
    try {
      const result = await signIn("credentials", { redirect: false, callbackUrl: "/", schoolCode: parsed.data.schoolCode, schoolLoginId: parsed.data.userId, password: parsed.data.password });
      if (!result || result.error || !result.ok) { setError("Invalid school code, user ID or password. Please try again later if you have made several attempts."); setBusy(false); return; }
      router.replace("/"); router.refresh();
    } catch { setError("Unable to connect. Please check your connection and try again."); setBusy(false); }
  }
  return <div><p className="mb-3 text-xs font-semibold tracking-[0.18em] text-indigo-600 uppercase">Your school, connected</p><h2 className="text-3xl font-semibold tracking-tight">Welcome back</h2><p className="mt-2 text-sm leading-6 text-slate-500">Sign in to your school account to continue.</p>
    <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm leading-5 text-red-700">{error}</div>}
      {([ {key:"schoolCode", label:"School Code", placeholder:"Enter your school code", icon:School, auto:"organization"}, {key:"userId", label:"User ID", placeholder:"Enter your user ID", icon:UserRound, auto:"username"} ] as const).map(({key,label,placeholder,icon:Icon,auto}) => <div key={key}><label htmlFor={key} className="mb-2 block text-sm font-medium text-slate-700">{label}</label><div className="relative"><Icon aria-hidden="true" className="absolute top-3.5 left-3.5 size-5 text-slate-400"/><input id={key} name={key} className={inputClass} placeholder={placeholder} autoComplete={auto} value={fields[key]} onChange={(e)=>setFields({...fields,[key]:e.target.value})} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `${key}-error` : undefined}/></div>{errors[key] && <p id={`${key}-error`} className="mt-1 text-sm text-red-700">{errors[key]}</p>}</div>)}
      <div><div className="mb-2 flex justify-between gap-2"><label htmlFor="password" className="text-sm font-medium text-slate-700">Password</label><Link href="/forgot-password" className="text-sm font-medium text-indigo-700 hover:text-indigo-800">Forgot password?</Link></div><div className="relative"><LockKeyhole aria-hidden="true" className="absolute top-3.5 left-3.5 size-5 text-slate-400"/><input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" className={inputClass} placeholder="Enter your password" value={fields.password} onChange={(e)=>setFields({...fields,password:e.target.value})} aria-invalid={!!errors.password} aria-describedby={errors.password ? "password-error" : undefined}/><button type="button" onClick={()=>setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} className="absolute top-0 right-0 flex h-12 w-12 items-center justify-center rounded-lg text-slate-500 focus-visible:outline-2 focus-visible:outline-indigo-600">{show ? <EyeOff className="size-5"/> : <Eye className="size-5"/>}</button></div>{errors.password && <p id="password-error" className="mt-1 text-sm text-red-700">{errors.password}</p>}</div>
      <button disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60">{busy ? <><LoaderCircle className="size-4 animate-spin"/> Signing in…</> : <>Sign in <ArrowRight className="size-4"/></>}</button>
    </form><div className="mt-8 space-y-3 border-t border-slate-100 pt-6 text-center text-sm text-slate-500"><p><Link href="/login" className="font-semibold text-indigo-700 hover:underline">Sign in with email</Link></p><p>First time here? <Link href="/activate" className="font-semibold text-indigo-700 hover:underline">Activate your account</Link></p></div>
  </div>;
}
