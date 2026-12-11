"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { logAuditEvent } from "@/lib/audit-log";
import { todayISO } from "@/lib/format";
import { DEPARTMENTS_LIST, ROLES_LIST, addEmployee, generateEmployeeCode, type Employee } from "@/lib/employees-store";
import { validateNewEmployee, type NewEmployeeErrors, type NewEmployeeForm } from "@/lib/hr-employees";

const NO_MANAGER = "__none";

const BLANK: NewEmployeeForm = { name: "", role: "", department: "", title: "", employeeCode: "", email: "", phone: "", address: "", joined: "", manager: "", salary: "" };
/** Read on open (not on render): the next free code and today's date. */
const emptyForm = (): NewEmployeeForm => ({ ...BLANK, employeeCode: generateEmployeeCode(), joined: todayISO() });

/**
 * New employee profile. Role and department start empty and must be chosen (they decide what
 * the person can see and who targets them). On success the new profile opens.
 */
export function AddEmployeeDialog({ open, onOpenChange, employees, departments, onCreated }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: Employee[];
  departments: string[];
  onCreated: (emp: Employee) => void;
}) {
  const identity = useIdentity();
  const [form, setForm] = useState<NewEmployeeForm>(BLANK);
  const [errors, setErrors] = useState<NewEmployeeErrors>({});
  const [tried, setTried] = useState(false);

  useEffect(() => { if (open) { setForm(emptyForm()); setErrors({}); setTried(false); } }, [open]);

  const set = (patch: Partial<NewEmployeeForm>) => {
    const next = { ...form, ...patch };
    setForm(next);
    if (tried) setErrors(validateNewEmployee(next, employees));
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    const errs = validateNewEmployee(form, employees);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const created = addEmployee({
      name: form.name.trim(), role: form.role, department: form.department, status: "Active",
      email: form.email.trim(), location: form.address.trim(), joined: form.joined,
      title: form.title.trim() || undefined, employeeCode: form.employeeCode.trim() || undefined,
      phone: form.phone.trim() || undefined, address: form.address.trim() || undefined,
      manager: form.manager || undefined, salary: form.salary.trim() ? Number(form.salary) : undefined,
    });
    logAuditEvent({
      category: "admin", action: "employee_created",
      actorId: identity.employeeId, actorName: identity.employeeName,
      subjectId: created.id, subjectName: created.name,
      description: `Employee profile created: ${created.name}`,
      details: `${created.role}${created.department ? ` · ${created.department}` : ""}${created.employeeCode ? ` · ${created.employeeCode}` : ""}`,
    });
    onOpenChange(false);
    onCreated(created);
  }

  const missing = (["name", "role", "department"] as const).filter(k => errors[k]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add employee</DialogTitle>
          <DialogDescription>Creates the HR profile. A sign-in account is set up separately in Settings › Users.</DialogDescription>
        </DialogHeader>
        <form id="add-employee" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
          <FormField label="Full name" htmlFor="ae-name" required error={errors.name} className="sm:col-span-2">
            <Input id="ae-name" value={form.name} onChange={e => set({ name: e.target.value })} autoComplete="off" dir="auto" />
          </FormField>
          <FormField label="Role" required error={errors.role} help="Decides what this person can open.">
            <Select value={form.role} onValueChange={v => set({ role: v })}>
              <SelectTrigger aria-label="Role" aria-invalid={!!errors.role}><SelectValue placeholder="Choose a role" /></SelectTrigger>
              <SelectContent>{ROLES_LIST.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
          <FormField label="Department" required error={errors.department}>
            <Select value={form.department} onValueChange={v => set({ department: v })}>
              <SelectTrigger aria-label="Department" aria-invalid={!!errors.department}><SelectValue placeholder="Choose a department" /></SelectTrigger>
              <SelectContent>{(departments.length ? departments : [...DEPARTMENTS_LIST]).map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
          <FormField label="Job title" htmlFor="ae-title">
            <Input id="ae-title" value={form.title} onChange={e => set({ title: e.target.value })} placeholder="e.g. Senior Property Consultant" />
          </FormField>
          <FormField label="Employee code" htmlFor="ae-code" error={errors.employeeCode}>
            <div className="flex gap-2">
              <Input id="ae-code" value={form.employeeCode} onChange={e => set({ employeeCode: e.target.value })} className="min-w-0 flex-1" />
              <Button type="button" variant="outline" size="icon" className="h-10 w-10 shrink-0" aria-label="Generate the next employee code"
                onClick={() => set({ employeeCode: generateEmployeeCode() })}>
                <RefreshCw aria-hidden className="h-4 w-4" />
              </Button>
            </div>
          </FormField>
          <FormField label="Email" htmlFor="ae-email" error={errors.email}>
            <Input id="ae-email" type="email" inputMode="email" value={form.email} onChange={e => set({ email: e.target.value })} placeholder="name@company.com" />
          </FormField>
          <FormField label="Phone" htmlFor="ae-phone" error={errors.phone} help="Used for the WhatsApp welcome link.">
            <Input id="ae-phone" type="tel" inputMode="tel" value={form.phone} onChange={e => set({ phone: e.target.value })} placeholder="01xx xxx xxxx" />
          </FormField>
          <FormField label="Direct manager">
            <Select value={form.manager || NO_MANAGER} onValueChange={v => set({ manager: v === NO_MANAGER ? "" : v })}>
              <SelectTrigger aria-label="Direct manager"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_MANAGER}>No manager</SelectItem>
                {employees.filter(e => e.status === "Active").map(e => <SelectItem key={e.id} value={e.name}>{e.name} · {e.role}</SelectItem>)}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Hiring date">
            <DatePicker value={form.joined} onChange={v => set({ joined: v })} ariaLabel="Hiring date" />
          </FormField>
          <FormField label="Address" htmlFor="ae-address" className="sm:col-span-2">
            <Input id="ae-address" value={form.address} onChange={e => set({ address: e.target.value })} dir="auto" />
          </FormField>
          <FormField label="Monthly salary (EGP)" htmlFor="ae-salary" error={errors.salary}>
            <Input id="ae-salary" inputMode="numeric" value={form.salary} onChange={e => set({ salary: e.target.value })} className="tabular-nums" />
          </FormField>
        </form>
        {missing.length > 0 && (
          <p role="alert" className="text-sm text-danger-700 dark:text-rose-300">
            Still needed: {missing.map(k => ({ name: "full name", role: "role", department: "department" })[k]).join(", ")}.
          </p>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" form="add-employee">Add employee</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
