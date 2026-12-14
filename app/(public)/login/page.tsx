"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authenticateUser, setSession, getSession, loadEmployees } from "@/lib/employees-store";
import { SIGN_IN_FAILED_MESSAGE, signInFailureDetail } from "@/lib/sign-in";
import { saveIdentity } from "@/lib/identity-store";
import { logAuthEvent } from "@/lib/auth-audit";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { FormAlert, PasswordInput, PublicCard, PUBLIC_INPUT, Spinner } from "@/components/public/public-ui";
import { HRContactLinks } from "@/components/public/support-contact";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  // Already signed in → home.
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
    const trimmedEmail = email.trim();
    const missing = {
      email: trimmedEmail ? undefined : "Enter your work email.",
      password: password ? undefined : "Enter your password.",
    };
    setFieldErrors(missing);
    if (missing.email) { emailRef.current?.focus(); return; }
    if (missing.password) { passwordRef.current?.focus(); return; }

    setLoading(true);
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
          logAuthEvent({ employeeId: emp.id, employeeName: emp.name, action: "forced_change_required" });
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
        passwordRef.current?.select();
      }
    } catch {
      setError("Something went wrong signing you in. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-1 items-start justify-center sm:items-center">
      <PublicCard title="Sign in" description="Use the work email and password you set up from your welcome link.">
        <form onSubmit={handleSubmit} noValidate className="space-y-4" aria-describedby={error ? "login-error" : undefined}>
          {notice && !error && <FormAlert tone="info">{notice.replace(/\.$/, "")}<HRContactLinks prefix=": " />.</FormAlert>}
          {error && <FormAlert id="login-error">{error}</FormAlert>}

          <FormField label="Work email" htmlFor="login-email" error={fieldErrors.email}>
            <Input
              ref={emailRef}
              id="login-email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={e => { setEmail(e.target.value); setFieldErrors(f => ({ ...f, email: undefined })); }}
              aria-invalid={!!fieldErrors.email}
              aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
              placeholder="name@company.com"
              className={PUBLIC_INPUT}
            />
          </FormField>

          <FormField label="Password" htmlFor="login-password" error={fieldErrors.password}>
            <PasswordInput
              ref={passwordRef}
              id="login-password"
              autoComplete="current-password"
              value={password}
              onChange={e => { setPassword(e.target.value); setFieldErrors(f => ({ ...f, password: undefined })); }}
              aria-invalid={!!fieldErrors.password}
              aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
            />
          </FormField>

          <div className="flex items-start gap-2.5 pt-1">
            <Checkbox id="login-remember" checked={rememberMe} onCheckedChange={v => setRememberMe(v === true)} className="mt-0.5" aria-describedby="login-remember-help" />
            <div>
              <label htmlFor="login-remember" className="text-sm text-primary">Keep me signed in on this device</label>
              <p id="login-remember-help" className="text-pretty text-[13px] text-muted">30 days instead of 8 hours. Leave it off on a shared device.</p>
            </div>
          </div>

          <Button type="submit" disabled={loading} aria-busy={loading} className="h-11 w-full">
            {loading && <Spinner />}
            {loading ? "Signing in…" : "Sign in"}
          </Button>

          <p className="text-center text-sm">
            <Link href="/forgot-password" className="font-medium text-link underline-offset-4 hover:text-link-hover hover:underline">Forgot your password?</Link>
          </p>
        </form>
      </PublicCard>
    </div>
  );
}
