"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import {
  getSession, loadEmployees, updateEmployee, clearSession,
  setEmployeePassword, type Employee,
} from "@/lib/employees-store";
import { verifyPassword } from "@/lib/password";
import { describeIssue, scorePassword, MIN_LENGTH } from "@/lib/password-policy";
import { logAuthEvent } from "@/lib/auth-audit";

export default function ChangePasswordPage() {
  const router = useRouter();
  const [empId, setEmpId] = useState<string | null>(null);
  const [emp, setEmp] = useState<Employee | null>(null);
  const [name, setName] = useState("");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const id = getSession();
    if (!id) { router.replace("/login"); return; }
    const found = loadEmployees().find(e => e.id === id);
    if (!found) { router.replace("/login"); return; }
    setEmpId(found.id);
    setEmp(found);
    setName(found.name);
  }, [router]);

  const strength = useMemo(() => scorePassword(next), [next]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!empId || !emp) return;

    // Verify the current password. Hashed path first, then legacy plaintext for pre-migration records.
    let currentOk = false;
    if (emp.passwordHash && emp.passwordSalt) {
      currentOk = await verifyPassword(current, {
        hash: emp.passwordHash, salt: emp.passwordSalt, iterations: emp.passwordIterations ?? 100_000,
      });
    } else if (emp.password) {
      currentOk = emp.password === current;
    }
    if (!currentOk) { setError("Current password is incorrect."); return; }

    if (!strength.meetsMinimum) {
      setError("New password doesn't meet the requirements below.");
      return;
    }
    if (next === current) { setError("New password must be different from the current one."); return; }
    if (next !== confirm) { setError("The two new password entries don't match."); return; }

    setSaving(true);
    try {
      await setEmployeePassword(empId, next);
      updateEmployee(empId, { mustChangePassword: false });
      logAuthEvent({
        employeeId: empId, employeeName: name,
        actorId: empId, actorName: name,
        action: "password_set_by_user",
        details: "via /change-password",
      });
      setDone(true);
    } catch {
      setError("Something went wrong saving your password. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function handleContinue() {
    router.replace("/");
  }

  function handleCancelSignOut() {
    clearSession();
    router.replace("/login");
  }

  const CARD = "mx-auto w-full max-w-[460px] rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8";

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 px-4 py-10">
      <div className="mx-auto mb-6 flex max-w-[460px] items-center gap-3 border-b border-slate-200 pb-4">
        <Image src="/Logo.png" alt="B Investment" width={44} height={44} className="rounded-lg" />
        <div>
          <h1 className="text-base font-semibold text-slate-900">B Investment</h1>
          <p className="text-xs text-slate-500">Change your password</p>
        </div>
      </div>

      {done ? (
        <div className={CARD + " text-center"}>
          <CheckCircle2 className="mx-auto mb-3 h-12 w-12 text-emerald-500" />
          <h2 className="text-lg font-semibold text-slate-900">Password updated</h2>
          <p className="mt-1 text-sm text-slate-500">Use your new password every time you sign in from now on.</p>
          <button
            onClick={handleContinue}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B4F4B] py-2.5 text-sm font-semibold text-white hover:bg-[#0B4F4B]/90"
          >
            Continue to dashboard
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className={CARD}>
          <div className="mb-5 flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B4F4B]/10 text-[#0B4F4B]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Set your own password, {name.split(" ")[0]}</h2>
              <p className="mt-0.5 text-[13px] text-slate-500">For your security, please replace the temporary password with one only you know.</p>
            </div>
          </div>

          <div className="space-y-3">
            <PwInput id="current" label="Current password" value={current} onChange={setCurrent} show={showPw} autoFocus />
            <PwInput id="next"    label="New password"     value={next}    onChange={setNext}    show={showPw} />

            {next.length > 0 && (
              <StrengthMeter strength={strength} />
            )}

            <PwInput id="confirm" label="Confirm new password" value={confirm} onChange={setConfirm} show={showPw} />

            <label className="flex items-center gap-2 pt-1 text-xs text-slate-600">
              <input type="checkbox" checked={showPw} onChange={e => setShowPw(e.target.checked)} className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B4F4B] focus:ring-[#0B4F4B]" />
              Show passwords while I type
            </label>
          </div>

          {error && <p className="mt-3 text-sm font-medium text-rose-600">{error}</p>}

          <button
            type="submit"
            disabled={saving}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B4F4B] py-2.5 text-sm font-semibold text-white hover:bg-[#0B4F4B]/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Lock className="h-4 w-4" /> {saving ? "Saving…" : "Update password"}
          </button>

          <button type="button" onClick={handleCancelSignOut} className="mt-3 block w-full text-center text-[12px] text-slate-500 hover:text-slate-700">
            Sign out instead
          </button>
        </form>
      )}
    </div>
  );
}

function PwInput({ id, label, value, onChange, show, autoFocus }: { id: string; label: string; value: string; onChange: (v: string) => void; show: boolean; autoFocus?: boolean }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-slate-600">{label}</label>
      <input
        id={id}
        type={show ? "text" : "password"}
        value={value}
        onChange={e => onChange(e.target.value)}
        autoFocus={autoFocus}
        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0B4F4B]"
        autoComplete={id === "current" ? "current-password" : "new-password"}
      />
    </div>
  );
}

function StrengthMeter({ strength }: { strength: ReturnType<typeof scorePassword> }) {
  const barClass =
    strength.score <= 1 ? "bg-rose-500" :
    strength.score === 2 ? "bg-amber-500" :
    strength.score === 3 ? "bg-lime-500" : "bg-emerald-500";
  const widthPct = (strength.score / 4) * 100;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Strength</p>
        <p className="text-[11px] font-semibold text-slate-700">{strength.label}</p>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div className={`h-full transition-all ${barClass}`} style={{ width: `${widthPct}%` }} />
      </div>
      {strength.issues.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-[11px] text-slate-500">
          {strength.issues.map(k => (
            <li key={k} className="flex items-start gap-1.5">
              <span className="mt-0.5 text-rose-500">•</span>
              <span>{describeIssue(k)}</span>
            </li>
          ))}
        </ul>
      )}
      {strength.issues.length === 0 && (
        <p className="mt-2 text-[11px] text-emerald-700">Meets all requirements (min {MIN_LENGTH} chars, upper + lower + digit).</p>
      )}
    </div>
  );
}
