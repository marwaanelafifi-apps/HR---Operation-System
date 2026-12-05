"use client";

import { useState } from "react";
import Image from "next/image";
import { ArrowLeft, KeyRound, Send } from "lucide-react";
import Link from "next/link";
import { loadEmployees, generateWelcomeToken, hasLoginCredential, WELCOME_TOKEN_TTL_DAYS } from "@/lib/employees-store";
import { getAppBaseUrl } from "@/lib/app-base-url";
import { WAIcon } from "@/components/ui/wa-icon";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"form" | "result">("form");
  const [result, setResult] = useState<{
    found: boolean;
    empName?: string;
    empPhone?: string;
    welcomeLink?: string;
    expiresOn?: string;
  } | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    const emps = loadEmployees();
    const emp = emps.find(e => e.email?.toLowerCase() === trimmed);

    if (!emp || !hasLoginCredential(emp)) {
      setResult({ found: false });
      setStep("result");
      return;
    }

    const token = generateWelcomeToken(emp.id);
    if (!token) { setResult({ found: false }); setStep("result"); return; }

    const link = `${getAppBaseUrl()}/welcome/${token}`;
    const expiry = new Date();
    expiry.setDate(expiry.getDate() + WELCOME_TOKEN_TTL_DAYS);

    setResult({
      found: true,
      empName: emp.name,
      empPhone: emp.phone,
      welcomeLink: link,
      expiresOn: expiry.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" }),
    });
    setStep("result");
  }

  function sendViaWA() {
    if (!result?.welcomeLink) return;
    const firstName = result.empName?.split(" ")[0] ?? "there";
    const msg = `Hi ${firstName}, here is your OpsHub password reset link:\n${result.welcomeLink}\n\nThis link expires on ${result.expiresOn}.`;
    const waNum = (result.empPhone || "").replace(/\D/g, "");
    const intl = waNum.startsWith("0") ? `20${waNum.slice(1)}` : waNum;
    const url = `https://api.whatsapp.com/send?${intl ? `phone=${intl}&` : ""}text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function copyLink() {
    if (!result?.welcomeLink) return;
    navigator.clipboard.writeText(result.welcomeLink).catch(() => {});
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F5F8F7] px-4">
      <div className="w-full max-w-sm rounded-3xl bg-white shadow-2xl shadow-slate-200 overflow-hidden">
        {/* Header band */}
        <div className="bg-[#0B4F4B] px-8 py-8 flex flex-col items-center gap-4">
          <Image src="/Logo.png" alt="Logo" width={48} height={48} className="rounded-2xl" />
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8FD4C6]">OpsHub</p>
            <h1 className="mt-0.5 text-lg font-bold text-white">Reset your password</h1>
          </div>
        </div>

        <div className="px-8 py-8">
          {step === "form" && (
            <form onSubmit={handleSubmit} className="space-y-5">
              <p className="text-sm text-slate-500">Enter the email address linked to your account and we&apos;ll prepare a reset link.</p>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Email / Username</label>
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  placeholder="name@company.com"
                  className="w-full rounded-xl border border-[#DCE9E6] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-[#0B4F4B] focus:ring-2 focus:ring-[#0B4F4B]/20"
                />
              </div>
              <button
                type="submit"
                disabled={!email.trim()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B4F4B] py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#063C39] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <KeyRound className="h-4 w-4" /> Generate reset link
              </button>
              <Link href="/login" className="flex items-center justify-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 transition">
                <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
              </Link>
            </form>
          )}

          {step === "result" && result && !result.found && (
            <div className="space-y-5 text-center">
              <div className="rounded-xl bg-rose-50 border border-rose-100 p-4">
                <p className="text-sm font-semibold text-rose-700">No account found</p>
                <p className="mt-1 text-xs text-rose-600">No account matched that email address. Contact your HR admin for assistance.</p>
              </div>
              <button onClick={() => { setStep("form"); setResult(null); setEmail(""); }}
                className="text-xs font-semibold text-[#0B4F4B] hover:underline">
                Try a different email
              </button>
            </div>
          )}

          {step === "result" && result?.found && (
            <div className="space-y-4">
              <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-center">
                <p className="text-sm font-semibold text-emerald-800">Reset link ready</p>
                <p className="mt-0.5 text-xs text-emerald-600">For {result.empName} · expires {result.expiresOn}</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Reset link</p>
                <p className="break-all text-xs text-slate-600">{result.welcomeLink}</p>
              </div>

              <div className="space-y-2">
                {result.empPhone && (
                  <button onClick={sendViaWA}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] py-2.5 text-sm font-bold text-white hover:bg-[#1ebe5d] transition">
                    <WAIcon className="h-4 w-4" /> Send reset link on WhatsApp
                  </button>
                )}
                <button onClick={copyLink}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition">
                  <Send className="h-3.5 w-3.5" /> Copy link
                </button>
              </div>

              <p className="text-center text-[11px] text-slate-400">
                In production, this link would be sent automatically via email or WhatsApp.
              </p>

              <Link href="/login" className="flex items-center justify-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 transition">
                <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
