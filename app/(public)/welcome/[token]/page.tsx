"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import {
  getEmployeeByWelcomeToken, markWelcomeTokenUsed,
  clearSession, setEmployeePassword, updateEmployee, type Employee,
} from "@/lib/employees-store";
import { scorePassword } from "@/lib/password-policy";
import { logAuthEvent } from "@/lib/auth-audit";
import { fmtDateGB, fmtTimeShort } from "@/lib/format";
import { PRODUCT_NAME } from "@/lib/brand";
import { WELCOME_STEPS, welcomeLinkState } from "@/lib/welcome-link";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { HRContactLinks } from "@/components/public/support-contact";
import {
  FormAlert, PasswordChecklist, PasswordInput, PublicCard, PUBLIC_INPUT, Spinner, StatePanel, Steps,
} from "@/components/public/public-ui";

type Stage = "loading" | "invalid" | "expired" | "used" | "locked" | "verify" | "details" | "password" | "done";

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
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("loading");
  const [emp, setEmp] = useState<Employee | null>(null);
  const [verifyInput, setVerifyInput] = useState("");
  const [verifyError, setVerifyError] = useState("");
  const [attemptsLeft, setAttemptsLeft] = useState(MAX_VERIFY_ATTEMPTS);
  const [lockedUntil, setLockedUntil] = useState<string | null>(null);

  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwErrors, setPwErrors] = useState<{ next?: string; confirm?: string }>({});
  const [setupError, setSetupError] = useState("");
  const [saving, setSaving] = useState(false);
  const verifyRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLDivElement>(null);

  const strength = useMemo(() => scorePassword(newPw), [newPw]);

  useEffect(() => {
    const e = getEmployeeByWelcomeToken(token);
    const state = welcomeLinkState(e);
    setEmp(e);
    // A link that already set a password is single-use: it never opens the form again.
    if (state !== "ok") { setStage(state); return; }

    // Honor any lockout carried from a previous session on this device.
    const rec = readAttempts(token);
    if (rec.lockedUntil && new Date(rec.lockedUntil).getTime() > Date.now()) {
      setLockedUntil(rec.lockedUntil);
      setStage("locked");
      return;
    }
    const left = Math.max(0, MAX_VERIFY_ATTEMPTS - rec.used);
    setAttemptsLeft(left);
    if (left === 0) {
      // Attempts exhausted without a formal lockUntil — treat as locked and start the clock now.
      const until = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString();
      writeAttempts(token, { ...rec, lockedUntil: until });
      setLockedUntil(until);
      setStage("locked");
      return;
    }
    setStage("verify");
  }, [token]);

  // Each step change moves focus to the new step so keyboard and screen-reader users follow along.
  useEffect(() => {
    if (stage === "details" || stage === "password") headingRef.current?.focus();
  }, [stage]);

  function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!emp) return;
    const input = verifyInput.trim().toLowerCase();
    if (!input) { setVerifyError("Enter your email or phone number."); verifyRef.current?.focus(); return; }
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
        setLockedUntil(until);
        setStage("locked");
        return;
      }
      writeAttempts(token, { used });
      setAttemptsLeft(left);
      setVerifyError(`That doesn't match our record. ${left} attempt${left === 1 ? "" : "s"} left.`);
      verifyRef.current?.select();
      return;
    }
    // Success — clear attempt record and show the login details.
    clearAttempts(token);
    setStage("details");
  }

  async function handleSetup(e: React.FormEvent) {
    e.preventDefault();
    setSetupError("");
    setPwErrors({});
    if (!emp) return;
    if (!strength.meetsMinimum) { setPwErrors({ next: "Your password doesn't meet every point in the list yet." }); nextRef.current?.focus(); return; }
    if (newPw !== confirmPw) { setPwErrors({ confirm: "The two password entries don't match." }); confirmRef.current?.focus(); return; }
    setSaving(true);
    try {
      await setEmployeePassword(emp.id, newPw);
      // Welcome-flow passwords are chosen by the employee themselves — no forced change afterward.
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

  function goToSignIn() {
    try { clearSession(); } catch { /* storage unavailable */ }
    router.push("/login");
  }

  const center = "flex flex-1 items-start justify-center sm:items-center";
  const signIn = <Button className="h-11 w-full sm:w-auto" onClick={goToSignIn}>Go to sign in</Button>;
  const contact = <p className="text-[14px] text-muted">Need a new link? Ask HR to send you one<HRContactLinks prefix=": " />.</p>;

  if (stage === "loading") {
    return <div className={center}><p role="status" className="text-sm text-muted">Checking your link…</p></div>;
  }
  if (stage === "invalid") {
    return (
      <div className={center}>
        <StatePanel tone="warning" title="This link doesn't work">
          <p>It may have been typed or copied incompletely, or replaced by a newer link from HR.</p>
          {contact}
        </StatePanel>
      </div>
    );
  }
  if (stage === "expired") {
    return (
      <div className={center}>
        <StatePanel tone="warning" title="This link has expired">
          <p>Welcome links work for 7 days after HR sends them. Ask HR to send you a new one.</p>
          {contact}
        </StatePanel>
      </div>
    );
  }
  if (stage === "used") {
    return (
      <div className={center}>
        <StatePanel tone="neutral" title="Your password is already set" actions={signIn}>
          <p>This link was used to set up your account{emp?.welcomeTokenUsedAt ? ` on ${fmtDateGB(emp.welcomeTokenUsedAt)}` : ""}. Each link works once, so sign in with the password you chose.</p>
          <p className="text-[14px] text-muted">Forgot it, or wasn&apos;t it you? Tell HR<HRContactLinks prefix=": " />.</p>
        </StatePanel>
      </div>
    );
  }
  if (stage === "locked") {
    return (
      <div className={center}>
        <StatePanel tone="warning" icon={<Lock className="h-5 w-5" />} title="Too many attempts">
          <p>For your security, this link is paused{lockedUntil ? ` until ${fmtTimeShort(lockedUntil)}` : ""}. Try again after that with the email or phone number you gave HR.</p>
          {contact}
        </StatePanel>
      </div>
    );
  }
  if (stage === "done" && emp) {
    return (
      <div className={center} role="status">
        <StatePanel tone="success" title={`You're all set, ${emp.name.split(" ")[0]}`} actions={signIn}>
          <p>Your password is saved. Sign in with <span className="font-medium text-primary break-all">{emp.email}</span> and the password you just chose.</p>
          <div className="pt-2">
            <p className="text-sm font-semibold text-primary">On your first day</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px]">
              <li>Check in from Attendance when you arrive at the office.</li>
              <li>Open My profile to review your details and upload any documents HR asked for.</li>
              <li>Read the announcements from your team.</li>
              {emp.manager && <li>Your manager is {emp.manager}. Say hello!</li>}
            </ul>
          </div>
        </StatePanel>
      </div>
    );
  }
  if (!emp) return null;

  const step = stage === "verify" ? 0 : stage === "details" ? 1 : 2;
  const firstName = emp.name.split(" ")[0];
  return (
    <div className={center}>
      <div className="mx-auto w-full max-w-[440px]">
        <Steps steps={WELCOME_STEPS} current={step} className="mb-4" />
        <div ref={headingRef} tabIndex={-1} className="outline-none">
          {stage === "verify" && (
            <PublicCard title="Welcome to the team" description="First, confirm it's you: enter the email or phone number you gave HR.">
              <form onSubmit={handleVerify} noValidate className="space-y-4">
                <FormField label="Email or phone number" htmlFor="verify-input" error={verifyError}>
                  <Input
                    ref={verifyRef}
                    id="verify-input"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={verifyInput}
                    onChange={e => { setVerifyInput(e.target.value); setVerifyError(""); }}
                    aria-invalid={!!verifyError}
                    aria-describedby={verifyError ? "verify-input-error" : "verify-hint"}
                    placeholder="name@example.com or 01xxxxxxxxx"
                    className={PUBLIC_INPUT}
                  />
                </FormField>
                <Button type="submit" className="h-11 w-full">Continue</Button>
                <p id="verify-hint" className="text-[13px] text-muted">
                  {attemptsLeft < MAX_VERIFY_ATTEMPTS ? `${attemptsLeft} attempt${attemptsLeft === 1 ? "" : "s"} left. ` : ""}
                  This link works once and for 7 days.
                </p>
              </form>
            </PublicCard>
          )}

          {stage === "details" && (
            <PublicCard title={`Your login details, ${firstName}`} description={`This is what you'll use to sign in to ${PRODUCT_NAME}.`}>
              <dl className="divide-y divide-[var(--border-muted)] rounded-md border border-muted">
                <Detail label="Sign-in email" value={emp.email} />
                <Detail label="Name" value={emp.name} />
                {emp.title || emp.role ? <Detail label="Role" value={emp.title || emp.role} /> : null}
                {emp.department ? <Detail label="Department" value={emp.department} /> : null}
              </dl>
              <p className="mt-3 text-[13px] text-muted">Something wrong here? Tell HR before you continue.</p>
              <Button className="mt-5 h-11 w-full" onClick={() => setStage("password")}>Continue</Button>
            </PublicCard>
          )}

          {stage === "password" && (
            <PublicCard title="Set your password" description="Choose a password only you know. It's stored as a one-way code, so even HR can't read it.">
              <form onSubmit={handleSetup} noValidate className="space-y-4">
                {setupError && <FormAlert>{setupError}</FormAlert>}
                <input type="email" autoComplete="username" value={emp.email} readOnly hidden />
                <FormField label="New password" htmlFor="new-pw" error={pwErrors.next}>
                  <PasswordInput ref={nextRef} id="new-pw" autoComplete="new-password" revealLabel="new password"
                    value={newPw} onChange={e => setNewPw(e.target.value)} aria-invalid={!!pwErrors.next}
                    aria-describedby={pwErrors.next ? "new-pw-error welcome-rules" : "welcome-rules"} />
                </FormField>
                <FormField label="Confirm password" htmlFor="confirm-pw" error={pwErrors.confirm}>
                  <PasswordInput ref={confirmRef} id="confirm-pw" autoComplete="new-password" revealLabel="confirmation"
                    value={confirmPw} onChange={e => setConfirmPw(e.target.value)} aria-invalid={!!pwErrors.confirm}
                    aria-describedby={pwErrors.confirm ? "confirm-pw-error" : undefined} />
                </FormField>
                <PasswordChecklist id="welcome-rules" password={newPw} confirm={confirmPw} />
                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                  <Button type="button" variant="outline" className="h-11 sm:w-auto" onClick={() => setStage("details")}>Back</Button>
                  <Button type="submit" disabled={saving} aria-busy={saving} className="h-11 flex-1">
                    {saving && <Spinner />}
                    {saving ? "Saving…" : "Save password"}
                  </Button>
                </div>
              </form>
            </PublicCard>
          )}
        </div>
        {stage === "verify" && <p className="mt-4 text-center text-sm"><Link href="/login" className="font-medium text-link underline-offset-4 hover:text-link-hover hover:underline">I already have a password</Link></p>}
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 px-3 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="break-all text-[15px] font-medium text-primary sm:text-right">{value}</dd>
    </div>
  );
}
