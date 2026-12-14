"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  getSession, loadEmployees, updateEmployee, clearSession,
  setEmployeePassword, type Employee,
} from "@/lib/employees-store";
import { verifyPassword } from "@/lib/password";
import { scorePassword } from "@/lib/password-policy";
import { logAuthEvent } from "@/lib/auth-audit";
import { PRODUCT_NAME } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { FormAlert, PasswordChecklist, PasswordInput, PublicCard, Spinner, StatePanel } from "@/components/public/public-ui";

type Field = "current" | "next" | "confirm";

export default function ChangePasswordPage() {
  const router = useRouter();
  const [emp, setEmp] = useState<Employee | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const refs = { current: useRef<HTMLInputElement>(null), next: useRef<HTMLInputElement>(null), confirm: useRef<HTMLInputElement>(null) };

  useEffect(() => {
    const id = getSession();
    if (!id) { router.replace("/login"); return; }
    const found = loadEmployees().find(e => e.id === id);
    if (!found) { router.replace("/login"); return; }
    setEmp(found);
  }, [router]);

  const strength = useMemo(() => scorePassword(next), [next]);

  function fail(field: Field, message: string) {
    setErrors({ [field]: message });
    refs[field].current?.focus();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setErrors({});
    if (!emp) return;
    if (!current) return fail("current", "Enter the password you signed in with.");

    // Verify the current password against the stored digest (plaintext is never stored or compared).
    let currentOk = false;
    if (emp.passwordHash && emp.passwordSalt) {
      currentOk = await verifyPassword(current, {
        hash: emp.passwordHash, salt: emp.passwordSalt, iterations: emp.passwordIterations ?? 100_000,
      });
    }
    if (!currentOk) return fail("current", "Current password is incorrect.");
    if (!strength.meetsMinimum) return fail("next", "The new password doesn't meet every point in the list yet.");
    if (next === current) return fail("next", "Choose a password different from the current one.");
    if (next !== confirm) return fail("confirm", "The two new password entries don't match.");

    setSaving(true);
    try {
      await setEmployeePassword(emp.id, next);
      updateEmployee(emp.id, { mustChangePassword: false });
      logAuthEvent({
        employeeId: emp.id, employeeName: emp.name,
        actorId: emp.id, actorName: emp.name,
        action: "password_set_by_user",
        details: "via /change-password",
      });
      setDone(true);
    } catch {
      setFormError("Something went wrong saving your password. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function handleCancelSignOut() {
    clearSession();
    router.replace("/login");
  }

  if (done) {
    return (
      <div className="flex flex-1 items-start justify-center sm:items-center" role="status">
        <StatePanel tone="success" title="Password updated" actions={<Button className="h-11 w-full" onClick={() => router.replace("/")}>Continue to {PRODUCT_NAME}</Button>}>
          <p>Use your new password every time you sign in from now on.</p>
        </StatePanel>
      </div>
    );
  }

  const describe = (f: Field, extra?: string) => [errors[f] ? `cp-${f}-error` : "", extra ?? ""].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-1 items-start justify-center sm:items-center">
      <PublicCard
        title={emp ? `Set your own password, ${emp.name.split(" ")[0]}` : "Set your own password"}
        description="Replace the temporary password with one only you know. HR can't see it."
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {formError && <FormAlert>{formError}</FormAlert>}
          <FormField label="Current password" htmlFor="cp-current" error={errors.current}>
            <PasswordInput ref={refs.current} id="cp-current" autoComplete="current-password" revealLabel="current password"
              value={current} onChange={e => setCurrent(e.target.value)} aria-invalid={!!errors.current} aria-describedby={describe("current")} />
          </FormField>
          <FormField label="New password" htmlFor="cp-next" error={errors.next}>
            <PasswordInput ref={refs.next} id="cp-next" autoComplete="new-password" revealLabel="new password"
              value={next} onChange={e => setNext(e.target.value)} aria-invalid={!!errors.next} aria-describedby={describe("next", "cp-rules")} />
          </FormField>
          <FormField label="Confirm new password" htmlFor="cp-confirm" error={errors.confirm}>
            <PasswordInput ref={refs.confirm} id="cp-confirm" autoComplete="new-password" revealLabel="confirmation"
              value={confirm} onChange={e => setConfirm(e.target.value)} aria-invalid={!!errors.confirm} aria-describedby={describe("confirm")} />
          </FormField>
          <PasswordChecklist id="cp-rules" password={next} confirm={confirm} />

          <Button type="submit" disabled={saving} aria-busy={saving} className="h-11 w-full">
            {saving && <Spinner />}
            {saving ? "Saving…" : "Update password"}
          </Button>
          <Button type="button" variant="ghost" onClick={handleCancelSignOut} className="h-11 w-full">Sign out instead</Button>
        </form>
      </PublicCard>
    </div>
  );
}
