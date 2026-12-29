"use client";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { schoolSettingsSchema } from "./settings-schema";
import { saveSchoolSettings } from "./settings-action";

export type SchoolFields = { name: string; code: string; email: string; phone: string; address: string; city: string; country: string; timeZone: string; currency: string };
const fields: Array<{ key: keyof SchoolFields; label: string; hint?: string }> = [
  { key: "name", label: "School name" }, { key: "code", label: "School code", hint: "Letters, numbers, hyphens and underscores. Leading zeros are preserved." },
  { key: "email", label: "Official email" }, { key: "phone", label: "Phone" }, { key: "address", label: "Address" }, { key: "city", label: "City" },
  { key: "country", label: "Country" }, { key: "timeZone", label: "Time zone", hint: "For example, Asia/Karachi" }, { key: "currency", label: "Currency", hint: "Three-letter code, such as PKR" },
];
export function SettingsForm({ initial }: { initial: SchoolFields }) {
  const [values, setValues] = useState(initial), [savedCode, setSavedCode] = useState(initial.code);
  const [errors, setErrors] = useState<Partial<Record<keyof SchoolFields, string>>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [password, setPassword] = useState(""), [pending, startTransition] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => () => { if (dialog.current?.open) dialog.current.close(); }, []);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(null);
    const parsed = schoolSettingsSchema.safeParse(values);
    if (!parsed.success) {
      const next: Partial<Record<keyof SchoolFields, string>> = {};
      for (const issue of parsed.error.issues) { const key = issue.path[0] as keyof SchoolFields; next[key] ??= issue.message; }
      setErrors(next); return;
    }
    setErrors({});
    if (parsed.data.code !== savedCode) { setPassword(""); dialog.current?.showModal(); return; }
    save("");
  }
  function save(confirmation: string) {
    startTransition(async () => {
      try {
        const result = await saveSchoolSettings(values, confirmation);
        setMessage({ ok: result.ok, text: result.message });
        if (result.ok) { const normalized = values.code.trim().toUpperCase(); setSavedCode(normalized); setValues((v) => ({ ...v, code: normalized, currency: v.currency.trim().toUpperCase() })); dialog.current?.close(); setPassword(""); }
      } catch { setMessage({ ok: false, text: "Unable to connect. Please try again." }); }
    });
  }
  return <><form onSubmit={submit} className="space-y-6"><div className="grid gap-5 sm:grid-cols-2">{fields.map(({ key, label, hint }) => <div key={key} className={key === "address" ? "sm:col-span-2" : ""}><label htmlFor={key} className="mb-2 block text-sm font-medium text-slate-700">{label}</label><input id={key} type={key === "email" ? "email" : "text"} value={values[key]} onChange={(event) => setValues({ ...values, [key]: event.target.value })} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `${key}-error` : hint ? `${key}-hint` : undefined} className="h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100"/>{errors[key] ? <p id={`${key}-error`} className="mt-1 text-sm text-red-700">{errors[key]}</p> : hint && <p id={`${key}-hint`} className="mt-1 text-xs leading-5 text-slate-500">{hint}</p>}</div>)}</div>{message && <p role={message.ok ? "status" : "alert"} className={`rounded-lg p-3 text-sm ${message.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{message.text}</p>}<button disabled={pending} className="rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">{pending ? "Saving…" : "Save school settings"}</button></form>
    <dialog ref={dialog} aria-labelledby="confirm-code-title" className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/50"><h2 id="confirm-code-title" className="text-lg font-semibold">Confirm school code change</h2><p className="mt-3 text-sm leading-6 text-slate-600">School-ID sign-in will require the new code. The previous code will stop working. Confirm with your own password.</p><label htmlFor="confirm-password" className="mt-5 mb-2 block text-sm font-medium text-slate-700">Your password</label><input id="confirm-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="h-12 w-full rounded-lg border border-slate-300 px-4 focus:outline-2 focus:outline-indigo-600"/>{message && !message.ok && <p role="alert" className="mt-3 text-sm text-red-700">{message.text}</p>}<div className="mt-6 flex justify-end gap-2"><button type="button" disabled={pending} onClick={() => { dialog.current?.close(); setPassword(""); setMessage(null); }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button><button type="button" disabled={pending || !password} onClick={() => save(password)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pending ? "Saving…" : "Confirm change"}</button></div></dialog></>;
}
