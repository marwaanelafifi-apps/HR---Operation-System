"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useIdentity } from "@/components/identity-context";
import { logAuditEvent } from "@/lib/audit-log";
import { generateEmployeeCode, loadEmployees, updateEmployee, type Employee } from "@/lib/employees-store";
import { SALARY_CHANGED_ACTION } from "@/lib/finance-view";
import { validateProfileEdit, type NewEmployeeErrors } from "@/lib/hr-employees";

type Form = {
  name: string; title: string; employeeCode: string; email: string; phone: string; address: string;
  manager: string; joined: string; probationEndDate: string; salary: string; showSalaryToEmployee: boolean;
};

const NO_MANAGER = "__none";

function formOf(emp: Employee): Form {
  return {
    name: emp.name, title: emp.title ?? "", employeeCode: emp.employeeCode ?? "", email: emp.email ?? "", phone: emp.phone ?? "",
    address: emp.address ?? "", manager: emp.manager ?? "", joined: emp.joined ?? "", probationEndDate: emp.probationEndDate ?? "",
    salary: emp.salary !== undefined ? String(emp.salary) : "", showSalaryToEmployee: emp.showSalaryToEmployee ?? false,
  };
}

/**
 * Edit an employee's HR details. Role, department and status live in Settings › Users (linked).
 * Closing with changes asks first instead of dropping them.
 */
export function EditProfileDialog({ emp, open, onOpenChange, onSaved }: {
  emp: Employee; open: boolean; onOpenChange: (o: boolean) => void; onSaved: () => void;
}) {
  const me = useIdentity();
  const [form, setForm] = useState<Form>(() => formOf(emp));
  const [errors, setErrors] = useState<NewEmployeeErrors>({});
  const [tried, setTried] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [people, setPeople] = useState<Employee[]>([]);

  useEffect(() => { if (open) { setForm(formOf(emp)); setErrors({}); setTried(false); setPeople(loadEmployees()); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- reset on open only
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(formOf(emp)), [form, emp]);
  const check = (f: Form) => validateProfileEdit(f, emp, people);
  const set = (patch: Partial<Form>) => { const next = { ...form, ...patch }; setForm(next); if (tried) setErrors(check(next)); };

  function requestClose(o: boolean) {
    if (o) return onOpenChange(true);
    if (dirty) setConfirmClose(true); else onOpenChange(false);
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    const errs = check(form);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const salary = form.salary.trim() ? Number(form.salary) : undefined;
    // Finance pays from this figure, so every change is kept: old → new, by whom, when (the entry's time).
    if (salary !== emp.salary) logAuditEvent({
      category: "payroll", action: SALARY_CHANGED_ACTION, actorId: me.employeeId, actorName: me.employeeName,
      subjectId: emp.id, subjectName: emp.name, description: `Changed ${emp.name}'s monthly salary`,
      details: `${emp.salary ?? "not set"} → ${salary ?? "not set"} EGP`,
    });
    updateEmployee(emp.id, {
      name: form.name.trim(), title: form.title.trim() || undefined, employeeCode: form.employeeCode.trim() || undefined,
      email: form.email.trim(), phone: form.phone.trim() || undefined, address: form.address.trim(), manager: form.manager || undefined,
      joined: form.joined, probationEndDate: form.probationEndDate || undefined,
      salary, showSalaryToEmployee: form.showSalaryToEmployee,
    });
    onOpenChange(false);
    onSaved();
  }

  return (
    <>
      <Dialog open={open} onOpenChange={requestClose}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit {emp.name}</DialogTitle>
            <DialogDescription>
              Role, department and sign-in status are changed in <Link className="font-medium text-link underline-offset-2 hover:underline" href={`/admin?tab=users&linkEmployee=${encodeURIComponent(emp.id)}`}>Settings › Users</Link>.
            </DialogDescription>
          </DialogHeader>
          <form id="edit-profile" onSubmit={save} noValidate className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full name" htmlFor="ep-name" required error={errors.name} className="sm:col-span-2">
              <Input id="ep-name" value={form.name} onChange={e => set({ name: e.target.value })} dir="auto" />
            </FormField>
            <FormField label="Job title" htmlFor="ep-title"><Input id="ep-title" value={form.title} onChange={e => set({ title: e.target.value })} /></FormField>
            <FormField label="Employee code" htmlFor="ep-code" error={errors.employeeCode}>
              <div className="flex gap-2">
                <Input id="ep-code" value={form.employeeCode} onChange={e => set({ employeeCode: e.target.value })} className="min-w-0 flex-1" />
                <Button type="button" variant="outline" size="icon" className="h-10 w-10 shrink-0" aria-label="Generate the next employee code" onClick={() => set({ employeeCode: generateEmployeeCode() })}>
                  <RefreshCw aria-hidden className="h-4 w-4" />
                </Button>
              </div>
            </FormField>
            <FormField label="Email" htmlFor="ep-email" error={errors.email}><Input id="ep-email" type="email" inputMode="email" value={form.email} onChange={e => set({ email: e.target.value })} /></FormField>
            <FormField label="Phone" htmlFor="ep-phone" error={errors.phone} help="Used for WhatsApp links."><Input id="ep-phone" type="tel" inputMode="tel" value={form.phone} onChange={e => set({ phone: e.target.value })} /></FormField>
            <FormField label="Address" htmlFor="ep-address" className="sm:col-span-2"><Input id="ep-address" value={form.address} onChange={e => set({ address: e.target.value })} dir="auto" /></FormField>
            <FormField label="Direct manager">
              <Select value={form.manager || NO_MANAGER} onValueChange={v => set({ manager: v === NO_MANAGER ? "" : v })}>
                <SelectTrigger aria-label="Direct manager"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_MANAGER}>No manager</SelectItem>
                  {people.filter(p => p.id !== emp.id).map(p => <SelectItem key={p.id} value={p.name}>{p.name} · {p.role}</SelectItem>)}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Hiring date"><DatePicker value={/^\d{4}-\d{2}-\d{2}$/.test(form.joined) ? form.joined : ""} onChange={v => set({ joined: v })} ariaLabel="Hiring date" placeholder={form.joined || "Pick a date"} /></FormField>
            <FormField label="Probation ends" help="Leave empty when there is no probation.">
              <DatePicker value={form.probationEndDate} onChange={v => set({ probationEndDate: v })} ariaLabel="Probation end date" />
            </FormField>
            <FormField label="Monthly salary (EGP)" htmlFor="ep-salary" error={errors.salary}
              help={`Finance pays from this and sees it in Finance › Salaries. Every change is recorded (old → new)${emp.salary !== undefined ? `; now ${emp.salary.toLocaleString("en")} EGP` : ""}.`}>
              <Input id="ep-salary" inputMode="numeric" value={form.salary} onChange={e => set({ salary: e.target.value })} className="tabular-nums" />
            </FormField>
            <label className="flex items-center justify-between gap-3 rounded-md border border-border p-3 text-sm sm:col-span-2">
              <span><span className="block font-medium text-primary">Show the salary to {emp.name.split(" ")[0]}</span><span className="block text-secondary">They see it on their own profile.</span></span>
              <Switch checked={form.showSalaryToEmployee} onCheckedChange={c => set({ showSalaryToEmployee: c })} aria-label="Show the salary to the employee" />
            </label>
          </form>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => requestClose(false)}>Cancel</Button>
            <Button type="submit" form="edit-profile" disabled={!dirty}>Save changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={confirmClose} onOpenChange={setConfirmClose}
        title="Discard your changes?" description={`Your edits to ${emp.name}'s profile are not saved.`}
        confirmLabel="Discard changes" cancelLabel="Keep editing"
        onConfirm={() => { setConfirmClose(false); onOpenChange(false); }} />
    </>
  );
}
