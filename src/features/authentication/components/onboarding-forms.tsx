"use client";
import { useState, useEffect, useRef } from "react";
import { signIn } from "next-auth/react";
import { MailOpen, Eye, ArrowRight } from "lucide-react";
import {
  verifyRegistration,
  registerPrincipal,
  finishSchool,
  confirmOwnEmail,
  requestOwnEmail,
} from "../actions/onboarding";
import Link from "next/link";
const groups = [
  ["name", "School name"],
  ["code", "School code"],
  ["email", "Official email"],
  ["phone", "Phone"],
  ["address", "Address"],
  ["city", "City"],
  ["country", "Country"],
  ["year", "Academic year"],
  ["start", "Start date"],
  ["end", "End date"],
  ["timeZone", "Time zone"],
  ["currency", "Currency"],
];
function Password({ name, label }: { name: string; label: string }) {
  const [show, toggle] = useState(false);
  return (
    <label>
      {label}
      <span className="relative block">
        <input
          required
          name={name}
          onInput={(e) => {
            const el = e.currentTarget;
            const other = el.form?.elements.namedItem(
              "confirmation",
            ) as HTMLInputElement | null;
            const primary = el.form?.elements.namedItem(
              "password",
            ) as HTMLInputElement | null;
            el.setCustomValidity(
              Array.from(el.value).length < 15 || Array.from(el.value).length > 256
                ? "Use 15?256 characters."
                : "",
            );
            if (other && primary && other.value)
              other.setCustomValidity(
                other.value !== primary.value ? "Passwords do not match." : "",
              );
          }}
          autoComplete={name === "current" ? "current-password" : "new-password"}
          type={show ? "text" : "password"}
        />
        <button
          type="button"
          aria-label={show ? "Hide password" : "Show password"}
          onClick={() => toggle(!show)}
          className="absolute top-3 right-3"
        >
          <Eye size={20} />
        </button>
      </span>
    </label>
  );
}
export function Registration() {
  const [message, set] = useState(""),
    [masked, mask] = useState(""),
    [busy, wait] = useState(false),
    [cool, cooldown] = useState(0);
  const pendingData = useRef<FormData | null>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (cool) {
      const id = setTimeout(() => cooldown(cool - 1), 1000);
      return () => clearTimeout(id);
    }
  }, [cool]);
  async function submit(data: FormData) {
    wait(true);
    try {
      const reply = await registerPrincipal(data);
      if (reply === "OK") {
        pendingData.current = data;
        const email = String(data.get("email"));
        mask(email[0] + "•••@" + email.split("@")[1]);
        cooldown(60);
        set("");
      } else set(reply);
    } catch {
      set("Unable to connect. Try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <form ref={form} hidden={!!masked} className="school-form" action={submit}>
        <h2>Create your account</h2>
        <p>Get started with your school.</p>
        <label>
          Full Name
          <input name="name" autoComplete="name" required maxLength={120} />
        </label>
        <label>
          Email Address
          <input type="email" name="email" autoComplete="email" required />
        </label>
        <Password name="password" label="Password" />
        <small>Use a passphrase of 15–256 characters.</small>
        <Password name="confirmation" label="Confirm Password" />
        <button className="school-primary" disabled={busy}>
          Create Account <ArrowRight size={18} />
        </button>
      </form>
      {masked && (
        <div className="school-form">
          <MailOpen size={48} />
          <h2>Check your email</h2>
          <p>
            If eligible, {masked} will receive a verification link. Open it to set up your
            school.
          </p>
          <button
            disabled={busy || cool > 0}
            onClick={() => pendingData.current && submit(pendingData.current)}
          >
            Resend email {cool > 0 && "(" + cool + "s)"}
          </button>
          <a href="/login">Return to login</a>
        </div>
      )}
      <p role="status">{message}</p>
    </>
  );
}
function useLink() {
  const token = useRef("");
  useEffect(() => {
    if (location.hash) {
      token.current = location.hash.slice(1);
      history.replaceState(history.state, "", location.pathname);
    }
  }, []);
  return token;
}
export function OwnEmail({ confirm = false }: { confirm?: boolean }) {
  const token = useLink();
  const [message, set] = useState("");
  return (
    <form
      className="school-form"
      action={async (data) => {
        try {
          set(
            confirm ? await confirmOwnEmail(token.current) : await requestOwnEmail(data),
          );
        } catch {
          set("Sign in and try again.");
        }
      }}
    >
      <h2>{confirm ? "Confirm email ownership" : "Account email"}</h2>
      {!confirm && (
        <>
          <label>
            Email address
            <input name="email" type="email" required />
          </label>
          <label>
            Current password
            <input
              name="password"
              autoComplete="current-password"
              type="password"
              required
            />
          </label>
        </>
      )}
      <button className="school-primary">
        {confirm ? "Verify email" : "Send verification email"}
      </button>
      <p role="status">{message}</p>
      <Link href="/login">Return to sign in</Link>
    </form>
  );
}
export function SchoolWizard() {
  const token = useLink(),
    [step, go] = useState(-1),
    [message, set] = useState(""),
    [busy, wait] = useState(false);
  const [values, update] = useState<Record<string, string>>({
    email: "",
    phone: "",
    address: "",
    city: "",
    country: "Pakistan",
    timeZone: "Asia/Karachi",
    currency: "PKR",
  });
  if(step===-1)return <form className="school-form" action={async()=>{try{if(await verifyRegistration(token.current)){go(0);set("")}else set("This link has expired or was already used. Request a new verification email.")}catch{set("Unable to connect. Try again.")}}}><h2>Verify your email</h2><p>Confirm this address to start setting up your school.</p><button className="school-primary">Verify email</button><p role="status">{message}</p><Link href="/login">Return to sign in</Link></form>;
  const titles = [
    "School information",
    "Contact information",
    "Academic configuration",
    "Review and finish",
  ];
  return (
    <form
      className="school-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (step < 3) {
          go(step + 1);
          return;
        }
        if (busy) return;
        wait(true);
        try {
          const data = new FormData(e.currentTarget);
          for (const [key, val] of Object.entries(values)) data.set(key, val);
          const password = String(data.get("password"));
          const result = await finishSchool(token.current, data);
          if (result.email) {
            const auth = await signIn("unified-credentials", {
              redirect: false,
              identifier: result.email,
              password,
            });
            location.assign(auth?.ok && !auth.error ? "/admin" : "/login");
          } else set(result.error || "Unable to finish setup.");
        } catch {
          set("Unable to connect. Try again.");
        } finally {
          wait(false);
        }
      }}
    >
      <small>School setup · Step {step + 1} of 4</small>
      <progress max={4} value={step + 1} />
      <h2>{titles[step]}</h2>
      {(step === 0
        ? groups.slice(0, 2)
        : step === 1
          ? groups.slice(2, 7)
          : step === 2
            ? groups.slice(7)
            : []
      ).map(([key, label]) => (
        <label key={key}>
          {label}
          <input
            required={!["email", "phone", "address", "city"].includes(key)}
            type={
              ["start", "end"].includes(key) ? "date" : key === "email" ? "email" : "text"
            }
            value={values[key] || ""}
            onChange={(e) => update({ ...values, [key]: e.target.value })}
          />
        </label>
      ))}
      {step === 3 && (
        <>
          <dl>
            {groups.map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{values[key] || "—"}</dd>
              </div>
            ))}
          </dl>
          <Password label="Confirm your registration password" name="password" />
        </>
      )}
      <p role="alert">{message}</p>
      {step > 0 && (
        <button type="button" onClick={() => go(step - 1)}>
          Back
        </button>
      )}
      <button className="school-primary" disabled={busy}>
        {step === 3 ? "Finish setup" : "Continue"}
      </button>
    </form>
  );
}
