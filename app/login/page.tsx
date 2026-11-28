"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { authenticateUser, setSession, getSession } from "@/lib/employees-store";
import { saveIdentity } from "@/lib/identity-store";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Already logged in → redirect to home
  useEffect(() => {
    if (getSession()) router.replace("/");
  }, [router]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    setTimeout(() => {
      const emp = authenticateUser(email.trim(), password);
      if (emp) {
        setSession(emp.id);
        saveIdentity(emp.id);
        router.replace("/");
      } else {
        setError("Incorrect email or password.");
        setLoading(false);
      }
    }, 400);
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F5F8F7] px-4">
      {/* Card */}
      <div className="w-full max-w-sm rounded-3xl bg-white shadow-2xl shadow-slate-200 overflow-hidden">
        {/* Header band */}
        <div className="bg-[#0B4F4B] px-8 py-8 flex flex-col items-center gap-4">
          <Image src="/Logo.png" alt="Logo" width={56} height={56} className="rounded-2xl" />
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8FD4C6]">OpsHub</p>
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
              className="w-full rounded-xl border border-[#DCE9E6] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-[#0B4F4B] focus:ring-2 focus:ring-[#0B4F4B]/20"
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
                className="w-full rounded-xl border border-[#DCE9E6] px-3.5 py-2.5 pr-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-[#0B4F4B] focus:ring-2 focus:ring-[#0B4F4B]/20"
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
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B4F4B] py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#063C39] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        {/* Footer */}
        <p className="pb-6 text-center text-[11px] text-slate-400">
          Prototype mode · credentials set in Admin → Users
        </p>
      </div>
    </div>
  );
}
