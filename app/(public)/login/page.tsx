"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { authenticateUser, setSession, getSession, loadEmployees } from "@/lib/employees-store";
import { SIGN_IN_FAILED_MESSAGE, signInFailureDetail } from "@/lib/sign-in";
import { saveIdentity } from "@/lib/identity-store";
import { logAuthEvent } from "@/lib/auth-audit";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");

  // Already logged in → redirect to home
  useEffect(() => {
    if (getSession()) { router.replace("/"); return; }
    // Sent here because the session was ended (e.g. the account was deactivated). Neutral wording.
    if (new URLSearchParams(window.location.search).get("ended") === "1") {
      setNotice("You have been signed out. Contact HR if you need access.");
    }
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const trimmedEmail = email.trim();
    try {
      const result = await authenticateUser(trimmedEmail, password);
      if (result.ok) {
        const emp = result.employee;
        setSession(emp.id, rememberMe);
        saveIdentity(emp.id);
        logAuthEvent({
          employeeId: emp.id,
          employeeName: emp.name,
          actorId: emp.id,
          actorName: emp.name,
          action: "login_success",
          details: rememberMe ? "remember-me (30 days)" : "standard (8 hours)",
        });
        if (emp.mustChangePassword) {
          logAuthEvent({
            employeeId: emp.id,
            employeeName: emp.name,
            action: "forced_change_required",
          });
        }
        router.replace(emp.mustChangePassword ? "/change-password" : "/");
      } else {
        // Attribute the failure to a real employee record so the audit log has an id. The screen
        // shows one neutral message whatever the reason (no account, wrong password, inactive).
        const guess = result.employee ?? loadEmployees().find(x => x.email?.toLowerCase() === trimmedEmail.toLowerCase());
        logAuthEvent({
          employeeId: guess?.id ?? "unknown",
          employeeName: guess?.name ?? trimmedEmail,
          action: "login_failed",
          details: signInFailureDetail(result.reason),
        });
        setError(SIGN_IN_FAILED_MESSAGE);
        setLoading(false);
      }
    } catch {
      setError("Something went wrong signing you in. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-brand-25 px-4">
      {/* Card */}
      <div className="w-full max-w-sm rounded-3xl bg-white shadow-2xl shadow-slate-200 overflow-hidden">
        {/* Header band */}
        <div className="bg-brand-700 px-8 py-8 flex flex-col items-center gap-4">
          <Image src="/Logo.png" alt="Logo" width={56} height={56} className="rounded-2xl" />
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-300">OpsHub</p>
            <h1 className="mt-0.5 text-xl font-bold text-white">Sign in to your account</h1>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="px-8 py-8 space-y-4">
          {/* Email */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Email / Username
            </label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoComplete="username"
              placeholder="name@company.com"
              className="w-full rounded-xl border border-brand-100 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20"
            />
          </div>

          {/* Password */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Password
            </label>
            <div className="relative">
              <input
                type={showPw ? "text" : "password"}
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="Enter your password"
                className="w-full rounded-xl border border-brand-100 px-3.5 py-2.5 pr-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20"
              />
              <button
                type="button"
                onClick={() => setShowPw(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition"
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Remember me */}
          <label className="flex items-center gap-2 text-xs text-slate-600 select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={e => setRememberMe(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-brand-700 focus:ring-brand-700"
            />
            Keep me signed in for 30 days on this device
          </label>

          {/* Session ended notice */}
          {notice && !error && (
            <p role="status" className="rounded-xl border border-info-500/30 bg-info-50 px-3.5 py-2.5 text-xs font-medium text-info-700">
              {notice}
            </p>
          )}

          {/* Error */}
          {error && (
            <p className="rounded-xl bg-rose-50 border border-rose-100 px-3.5 py-2.5 text-xs font-medium text-rose-600">
              {error}
            </p>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={loading || !email || !password}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-800 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        {/* Forgot password */}
        <div className="pb-2 text-center">
          <a href="/forgot-password" className="text-xs text-brand-700 hover:underline dark:text-brand-300">
            Forgot your password?
          </a>
        </div>

        {/* Footer */}
        <p className="pb-6 text-center text-[11px] text-slate-400">
          Sessions expire after 8 hours unless &quot;Keep me signed in&quot; is checked.
        </p>
      </div>
    </div>
  );
}
