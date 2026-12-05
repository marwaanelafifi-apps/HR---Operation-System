"use client";

import { use, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { AlertTriangle, CheckCircle2, KeyRound, Lock, ShieldCheck } from "lucide-react";
import {
  getEmployeeByWelcomeToken, markWelcomeTokenUsed, isWelcomeTokenExpired,
  clearSession, setEmployeePassword, updateEmployee, type Employee,
} from "@/lib/employees-store";
import { scorePassword, describeIssue, MIN_LENGTH } from "@/lib/password-policy";
import { logAuthEvent } from "@/lib/auth-audit";
import { useRouter } from "next/navigation";

type Stage = "loading" | "invalid" | "expired" | "locked" | "verify" | "setup" | "done";

const MAX_VERIFY_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

// Persistent per-token rate-limit record. Using localStorage so closing the tab doesn't reset the budget;
// this is the honest prototype of what the backend will enforce server-side.
type AttemptsRecord = { used: number; lockedUntil?: string };
const attemptsKey = (token: string) => `opshub_welcome_verify_${token}`;

function readAttempts(token: string): AttemptsRecord {
  try {
    const raw = localStorage.getItem(attemptsKey(token));
    if (!raw) return { used: 0 };
    return JSON.parse(raw) as AttemptsRecord;
  } catch { return { used: 0 }; }
}
function writeAttempts(token: string, rec: AttemptsRecord) {
  try { localStorage.setItem(attemptsKey(token), JSON.stringify(rec)); } catch { /* storage unavailable */ }
}
function clearAttempts(token: string) {
  try { localStorage.removeItem(attemptsKey(token)); } catch { /* storage unavailable */ }
}

export default function WelcomePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [stage, setStage] = useState<Stage>("loading");
  const [emp, setEmp] = useState<Employee | null>(null);
  const [verifyInput, setVerifyInput] = useState("");
  const [verifyError, setVerifyError] = useState("");
  const [logoError, setLogoError] = useState(false);
  const router = useRouter();

  const [attemptsLeft, setAttemptsLeft] = useState(MAX_VERIFY_ATTEMPTS);
  const [lockedUntil, setLockedUntil] = useState<Date | null>(null);

  // Password-setup state (post-verification)
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [setupError, setSetupError] = useState("");
  const [saving, setSaving] = useState(false);

  const strength = useMemo(() => scorePassword(newPw), [newPw]);

  function handleGoToSignIn() {
    try { clearSession(); } catch { /* storage unavailable */ }
    router.push("/login");
  }

  useEffect(() => {
    const e = getEmployeeByWelcomeToken(token);
    if (!e) { setStage("invalid"); return; }
    if (isWelcomeTokenExpired(e)) { setEmp(e); setStage("expired"); return; }
    setEmp(e);

    // Honor any lockout carried from a previous session on this device.
    const rec = readAttempts(token);
    if (rec.lockedUntil && new Date(rec.lockedUntil).getTime() > Date.now()) {
      setLockedUntil(new Date(rec.lockedUntil));
      setStage("locked");
      return;
    }
    const left = Math.max(0, MAX_VERIFY_ATTEMPTS - rec.used);
    setAttemptsLeft(left);
    if (left === 0) {
      // Attempts exhausted without a formal lockUntil — treat as locked and start the clock now.
      const until = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString();
      writeAttempts(token, { ...rec, lockedUntil: until });
      setLockedUntil(new Date(until));
      setStage("locked");
      return;
    }
    setStage("verify");
  }, [token]);

  function handleVerify() {
    if (!emp) return;
    const input = verifyInput.trim().toLowerCase();
    if (!input) { setVerifyError("Enter your email or phone number."); return; }
    const emailMatch = emp.email?.toLowerCase() === input;
    const phoneDigits = (s: string) => s.replace(/\D/g, "");
    const phoneMatch = emp.phone && phoneDigits(emp.phone) === phoneDigits(input);
    if (!emailMatch && !phoneMatch) {
      const rec = readAttempts(token);
      const used = rec.used + 1;
      const left = Math.max(0, MAX_VERIFY_ATTEMPTS - used);
      if (left === 0) {
        const until = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString();
        writeAttempts(token, { used, lockedUntil: until });
        setLockedUntil(new Date(until));
        setStage("locked");
        return;
      }
      writeAttempts(token, { used });
      setAttemptsLeft(left);
      setVerifyError(`That doesn't match our record. ${left} attempt${left === 1 ? "" : "s"} left.`);
      return;
    }
    // Success — clear attempt record and move to password setup.
    clearAttempts(token);
    setStage("setup");
  }

  async function handleSetup() {
    setSetupError("");
    if (!emp) return;
    if (!strength.meetsMinimum) { setSetupError("Your password doesn't meet the requirements below."); return; }
    if (newPw !== confirmPw) { setSetupError("The two password entries don't match."); return; }
    setSaving(true);
    try {
      await setEmployeePassword(emp.id, newPw);
      // Welcome-flow passwords are chosen by the candidate themselves — no forced change afterward.
      updateEmployee(emp.id, { mustChangePassword: false });
      markWelcomeTokenUsed(token);
      logAuthEvent({
        employeeId: emp.id, employeeName: emp.name,
        actorId: emp.id, actorName: emp.name,
        action: "password_set_by_user",
        details: "via /welcome link",
      });
      logAuthEvent({
        employeeId: emp.id, employeeName: emp.name,
        action: "welcome_token_consumed",
        details: token,
      });
      setStage("done");
    } catch {
      setSetupError("Something went wrong saving your password. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const CARD = "mx-auto w-full max-w-[460px] rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8";

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 px-4 py-10">
      <div className="mx-auto mb-6 flex max-w-[460px] items-center gap-3 border-b border-slate-200 pb-4">
        {logoError ? (
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#0B4F4B] text-sm font-bold text-white" aria-label="OpsHub">OH</div>
        ) : (
          <Image src="/Logo.png" alt="OpsHub" width={44} height={44} className="rounded-lg" onError={() => setLogoError(true)} />
        )}
        <div>
          <h1 className="text-base font-semibold text-slate-900">B Investment</h1>
          <p className="text-xs text-slate-500">Welcome — first-time sign-in</p>
        </div>
      </div>

      {stage === "loading" && (
        <div className={CARD}>
          <p className="text-center text-sm text-slate-500">Loading…</p>
        </div>
      )}

      {stage === "invalid" && (
        <div className={CARD + " text-center"}>
          <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-amber-500" />
          <h2 className="text-lg font-semibold text-slate-900">This welcome link is not valid</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">It may have been used already or replaced by a newer invitation.</p>
          <p className="text-sm leading-6 text-slate-500">Please contact the hiring team for a new link.</p>
        </div>
      )}

      {stage === "expired" && (
        <div className={CARD + " text-center"}>
          <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-amber-500" />
          <h2 className="text-lg font-semibold text-slate-900">This welcome link has expired</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">Welcome links are valid for 7 days after they are sent.</p>
          <p className="text-sm leading-6 text-slate-500">Please contact the hiring team and ask them to send a new link.</p>
        </div>
      )}

      {stage === "locked" && (
        <div className={CARD + " text-center"}>
          <Lock className="mx-auto mb-3 h-10 w-10 text-rose-500" />
          <h2 className="text-lg font-semibold text-slate-900">Too many verification attempts</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            For your security, this link is temporarily locked
            {lockedUntil ? ` until ${lockedUntil.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}.
          </p>
          <p className="text-sm leading-6 text-slate-500">Come back later, or contact the hiring team for a new link.</p>
        </div>
      )}

      {stage === "verify" && emp && (
        <div className={CARD}>
          <div className="mb-5 flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B4F4B]/10 text-[#0B4F4B]"><Lock className="h-5 w-5" /></div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Verify your identity</h2>
              <p className="mt-0.5 text-[13px] text-slate-500">Enter the email or phone number you used in your job application. You&apos;ll set your password next — no one else will ever see it.</p>
            </div>
          </div>
          <label htmlFor="verify-input" className="mb-1.5 block text-xs font-semibold text-slate-600">Email or phone number</label>
          <input
            id="verify-input"
            value={verifyInput}
            onChange={e => { setVerifyInput(e.target.value); setVerifyError(""); }}
            onKeyDown={e => e.key === "Enter" && handleVerify()}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0B4F4B]"
            placeholder="name@example.com or 01xxxxxxxxx"
          />
          {verifyError && <p className="mt-2 text-xs font-medium text-rose-600">{verifyError}</p>}
          <button
            onClick={handleVerify}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B4F4B] py-2.5 text-sm font-semibold text-white hover:bg-[#0B4F4B]/90"
          >
            <CheckCircle2 className="h-4 w-4" /> Verify &amp; continue
          </button>
          <p className="mt-3 text-center text-[11px] text-slate-400">
            {attemptsLeft < MAX_VERIFY_ATTEMPTS ? `${attemptsLeft} attempt${attemptsLeft === 1 ? "" : "s"} left — ` : ""}
            This link is single-use.
          </p>
        </div>
      )}

      {stage === "setup" && emp && (
        <div className={CARD}>
          <div className="mb-5 flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><ShieldCheck className="h-5 w-5" /></div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Welcome, {emp.name.split(" ")[0]}</h2>
              <p className="mt-0.5 text-[13px] text-slate-500">Set the password you&apos;ll use to sign in. HR cannot see it — only you.</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 mb-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Your sign-in email</p>
            <p className="mt-0.5 text-sm font-medium text-slate-900 break-all">{emp.email}</p>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="new-pw" className="mb-1 block text-xs font-semibold text-slate-600">New password</label>
              <input
                id="new-pw"
                type={showPw ? "text" : "password"}
                value={newPw}
                onChange={e => setNewPw(e.target.value)}
                autoComplete="new-password"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0B4F4B]"
              />
            </div>

            {newPw.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Strength</p>
                  <p className="text-[11px] font-semibold text-slate-700">{strength.label}</p>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full transition-all ${
                      strength.score <= 1 ? "bg-rose-500" :
                      strength.score === 2 ? "bg-amber-500" :
                      strength.score === 3 ? "bg-lime-500" : "bg-emerald-500"
                    }`}
                    style={{ width: `${(strength.score / 4) * 100}%` }}
                  />
                </div>
                {strength.issues.length > 0 ? (
                  <ul className="mt-2 space-y-0.5 text-[11px] text-slate-500">
                    {strength.issues.map(k => (
                      <li key={k} className="flex items-start gap-1.5"><span className="mt-0.5 text-rose-500">•</span><span>{describeIssue(k)}</span></li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-[11px] text-emerald-700">Meets all requirements (min {MIN_LENGTH} chars, upper + lower + digit).</p>
                )}
              </div>
            )}

            <div>
              <label htmlFor="confirm-pw" className="mb-1 block text-xs font-semibold text-slate-600">Confirm password</label>
              <input
                id="confirm-pw"
                type={showPw ? "text" : "password"}
                value={confirmPw}
                onChange={e => setConfirmPw(e.target.value)}
                autoComplete="new-password"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0B4F4B]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={showPw} onChange={e => setShowPw(e.target.checked)} className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B4F4B] focus:ring-[#0B4F4B]" />
              Show passwords while I type
            </label>
          </div>

          {setupError && <p className="mt-3 text-xs font-medium text-rose-600">{setupError}</p>}

          <button
            onClick={handleSetup}
            disabled={saving}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B4F4B] py-2.5 text-sm font-semibold text-white hover:bg-[#0B4F4B]/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" /> {saving ? "Saving…" : "Save password & continue"}
          </button>
          <p className="mt-3 text-center text-[11px] text-slate-400">The password is stored only as a one-way hash — even HR cannot read it.</p>
        </div>
      )}

      {stage === "done" && emp && (
        <div className={CARD + " space-y-5"}>
          {/* Header */}
          <div className="text-center">
            <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-emerald-500" />
            <h2 className="text-xl font-bold text-slate-900">Account activated!</h2>
            <p className="mt-1 text-sm text-slate-500">
              Welcome to the team, <span className="font-semibold text-slate-700">{emp.name.split(" ")[0]}</span>.
            </p>
          </div>

          {/* Sign-in credentials */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Your sign-in email</p>
            <p className="mt-0.5 text-sm font-medium text-slate-900 break-all">{emp.email}</p>
          </div>

          {/* First-day guide */}
          <div>
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Your first day</p>
            <ul className="space-y-2.5">
              {[
                { icon: "✅", text: "Password set — you're ready to sign in" },
                { icon: "📍", text: "Open OpsHub and check in for attendance from your workplace" },
                { icon: "👤", text: "Visit your profile to review your info and upload any pending documents" },
                { icon: "📢", text: "Check the announcements board for any notices from your team" },
                emp.manager ? { icon: "🤝", text: `Your manager is ${emp.manager} — introduce yourself!` } : null,
              ].filter(Boolean).map((step, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700">
                  <span className="mt-0.5 text-base leading-none">{(step as { icon: string; text: string }).icon}</span>
                  <span>{(step as { icon: string; text: string }).text}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            onClick={handleGoToSignIn}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B4F4B] py-2.5 text-sm font-semibold text-white hover:bg-[#0B4F4B]/90 transition"
          >
            Sign in and start your first day →
          </button>
        </div>
      )}
    </div>
  );
}
