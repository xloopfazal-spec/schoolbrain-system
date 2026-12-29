"use client";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  UserRound,
} from "lucide-react";
import { Registration } from "./onboarding-forms";

type Tab = "login" | "new-account";
export function EmailLoginForm() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("login");
  const [identifier, setIdentifier] = useState(""),
    [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [showSchool, setShowSchool] = useState(false),
    [schoolCode, setSchoolCode] = useState("");
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const loginTab = useRef<HTMLButtonElement>(null),
    newTab = useRef<HTMLButtonElement>(null);
  function switchTab(next: Tab, focus = false) {
    setTab(next);
    if (focus) (next === "login" ? loginTab : newTab).current?.focus();
  }
  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      switchTab(
        event.key === "Home"
          ? "login"
          : event.key === "End"
            ? "new-account"
            : tab === "login"
              ? "new-account"
              : "login",
        true,
      );
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (
      identifier.includes("@") &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.trim())
    ) {
      setError("Enter a valid email address.");
      return;
    }
    if (!identifier.trim() || !password) {
      setError("Enter your account details.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const result = await signIn("unified-credentials", {
        redirect: false,
        callbackUrl: "/",
        identifier: identifier.trim(),
        password,
        schoolCode: showSchool ? schoolCode.trim().toUpperCase() : "",
      });
      if (!result?.ok || result.error) {
        setError(
          result?.error === "SchoolContextRequired"
            ? "Enter your school code to continue."
            : "Incorrect email, user ID or password.",
        );
        setShowSchool(
          !identifier.includes("@") || result?.error === "SchoolContextRequired",
        );
        setBusy(false);
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Unable to connect. Please try again.");
      setBusy(false);
    }
  }
  const input =
    "h-12 w-full rounded-lg border border-slate-300 bg-white pl-11 pr-12 text-base text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-100";
  return (
    <div className="w-full">
      <div
        role="tablist"
        aria-label="Account access"
        className="relative grid grid-cols-2 rounded-xl bg-slate-100 p-1"
      >
        <span
          aria-hidden="true"
          className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-lg bg-blue-600 transition-transform duration-300 motion-reduce:transition-none ${tab === "new-account" ? "translate-x-full" : ""}`}
        />
        <button
          ref={loginTab}
          id="login-tab"
          role="tab"
          type="button"
          aria-controls="login-panel"
          aria-selected={tab === "login"}
          tabIndex={tab === "login" ? 0 : -1}
          onKeyDown={onTabKey}
          onClick={() => switchTab("login")}
          className="relative rounded-lg py-2.5 text-sm font-semibold text-slate-800 focus-visible:outline-2 focus-visible:outline-indigo-600 aria-selected:text-white"
        >
          Login
        </button>
        <button
          ref={newTab}
          id="new-account-tab"
          role="tab"
          type="button"
          aria-controls="new-account-panel"
          aria-selected={tab === "new-account"}
          tabIndex={tab === "new-account" ? 0 : -1}
          onKeyDown={onTabKey}
          onClick={() => switchTab("new-account")}
          className="relative rounded-lg py-2.5 text-sm font-semibold text-slate-800 focus-visible:outline-2 focus-visible:outline-indigo-600 aria-selected:text-white"
        >
          New account
        </button>
      </div>
      <div
        onTouchStart={(event) => {
          const touch = event.touches[0];
          touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchEnd={(event) => {
          if (touchStart.current === null) return;
          const touch = event.changedTouches[0];
          if (!touch) return;
          const delta = touch.clientX - touchStart.current.x;
          if (
            Math.abs(delta) > 70 &&
            Math.abs(delta) > 2 * Math.abs(touch.clientY - touchStart.current.y)
          )
            switchTab(delta < 0 ? "new-account" : "login");
          touchStart.current = null;
        }}
      >
        <section
          id="login-panel"
          role="tabpanel"
          aria-labelledby="login-tab"
          hidden={tab !== "login"}
          className="pt-7"
        >
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Welcome back
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Sign in to continue to your school.
          </p>
          <form onSubmit={submit} className="mt-7 space-y-5" noValidate>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <div>
              <label
                htmlFor="identifier"
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Email or User ID
              </label>
              <div className="relative">
                <UserRound
                  className="absolute top-3.5 left-3.5 size-5 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="identifier"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    setShowSchool(false);
                    setSchoolCode("");
                  }}
                  className={input}
                  placeholder="Enter your email or user ID"
                />
              </div>
            </div>
            <div>
              <div className="mb-2 flex justify-between">
                <label htmlFor="password" className="text-sm font-medium text-slate-700">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-sm font-medium text-indigo-700 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <LockKeyhole
                  className="absolute top-3.5 left-3.5 size-5 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  type={visible ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={input}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setVisible(!visible)}
                  aria-label={visible ? "Hide password" : "Show password"}
                  aria-pressed={visible}
                  className="absolute top-0 right-0 flex h-12 w-12 items-center justify-center rounded-lg text-slate-500 focus-visible:outline-2 focus-visible:outline-indigo-600"
                >
                  {visible ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                </button>
              </div>
            </div>
            {showSchool && (
              <div>
                <label
                  htmlFor="school-code"
                  className="mb-2 block text-sm font-medium text-slate-700"
                >
                  School code{" "}
                  <span className="font-normal text-slate-500">(if needed)</span>
                </label>
                <input
                  id="school-code"
                  value={schoolCode}
                  onChange={(e) => setSchoolCode(e.target.value)}
                  className="h-12 w-full rounded-lg border border-slate-300 px-4 text-sm focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                  placeholder="Enter your school code"
                />
              </div>
            )}
            <button
              disabled={busy}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {busy ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" /> Signing in…
                </>
              ) : (
                <>
                  Sign in <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
        </section>
        <section
          id="new-account-panel"
          role="tabpanel"
          aria-labelledby="new-account-tab"
          hidden={tab !== "new-account"}
          className="pt-7"
        >
          <Registration />
        </section>
      </div>
    </div>
  );
}
