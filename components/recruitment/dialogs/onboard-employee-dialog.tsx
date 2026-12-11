"use client";

import { useEffect, useMemo, useState } from "react";
import { UserPlus } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { prefillDocsFromApplication } from "@/lib/employee-documents-store";
import { addEmployee, DEPARTMENTS_LIST, generateEmployeeCode, loadEmployees, ROLES_LIST, STATUS_LIST } from "@/lib/employees-store";
import { addMonthsISO, todayISO } from "@/lib/format";
import { setLinkedEmployee, type JobApplication } from "@/lib/job-applications-store";
import { OnboardSuccess, type CreatedEmployee } from "./onboard-success";

const NO_MANAGER = "__none";

type Form = {
  name: string; employeeCode: string; email: string; phone: string; title: string;
  role: string; department: string; manager: string; joined: string; probationEndDate: string;
  birthDate: string; address: string; salary: string; showSalary: boolean;
};

function initialForm(app: JobApplication): Form {
  return {
    name: app.fullName, employeeCode: generateEmployeeCode(), email: app.email, phone: app.phone, title: app.jobTitle,
    // No default: HR picks role and department on purpose (a wrong role grants the wrong access).
    role: "", department: "", manager: "",
    joined: app.startDate ?? todayISO(), probationEndDate: addMonthsISO(3, app.startDate || undefined),
    birthDate: app.birthDate, address: app.address,
    salary: app.agreedSalary ? String(app.agreedSalary) : "", showSalary: false,
  };
}

/** Turn an accepted application into an employee; prefilled from the application. */
export function OnboardEmployeeDialog({ app, open, onOpenChange }: { app: JobApplication; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { employeeName: hrName } = useIdentity();
  const [f, setF] = useState<Form>(() => initialForm(app));
  const [tried, setTried] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedEmployee | null>(null);
  const managers = useMemo(() => (open ? loadEmployees().map(e => e.name) : []), [open]);

  useEffect(() => {
    if (!open) return;
    setF(initialForm(app)); setTried(false); setError(""); setCreated(null);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- reset only when the dialog opens

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF(prev => ({ ...prev, [k]: v }));
  const missing = [!f.name.trim() && "full name", !f.role && "role", !f.department && "department"].filter(Boolean) as string[];

  function create() {
    setTried(true);
    if (missing.length) return;
    try {
      const emp = addEmployee({
        name: f.name.trim(), role: f.role, department: f.department, status: STATUS_LIST[0],
        email: f.email.trim(), location: "", joined: f.joined,
        title: f.title.trim() || undefined,
        employeeCode: f.employeeCode.trim() || undefined,
        salary: f.salary ? Number(f.salary) : undefined,
        showSalaryToEmployee: f.showSalary,
        phone: f.phone.trim() || undefined,
        address: f.address.trim() || undefined,
        manager: f.manager.trim() || undefined,
        birthDate: f.birthDate || undefined,
        probationEndDate: f.probationEndDate || undefined,
        photoData: app.photoData, idFrontData: app.idFrontData, idBackData: app.idBackData,
      });
      setLinkedEmployee(app.id, emp.id, emp.employeeCode, hrName);
      prefillDocsFromApplication(emp.id, hrName, {
        idFrontData: app.idFrontData, idBackData: app.idBackData, photoData: app.photoData, cvData: app.cvData, cvFileName: app.cvFileName,
      });
      setCreated({ empId: emp.id, empName: emp.name, empCode: emp.employeeCode, phone: f.phone, jobTitle: f.title.trim() || undefined });
    } catch {
      setError("Could not create the employee. Please check the fields and try again.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        {created ? (
          <OnboardSuccess app={app} created={created} onClose={() => onOpenChange(false)} />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Create employee profile</DialogTitle>
              <DialogDescription>Onboarding {app.fullName}. Fields are prefilled from the application.</DialogDescription>
            </DialogHeader>
            <form className="space-y-5" onSubmit={e => { e.preventDefault(); create(); }}>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Full name" htmlFor="ob-name" required error={tried && !f.name.trim() ? "Enter the name." : undefined}>
                  <Input id="ob-name" value={f.name} onChange={e => set("name", e.target.value)} />
                </FormField>
                <FormField label="Employee code" htmlFor="ob-code"><Input id="ob-code" value={f.employeeCode} onChange={e => set("employeeCode", e.target.value)} /></FormField>
                <FormField label="Email" htmlFor="ob-email"><Input id="ob-email" type="email" value={f.email} onChange={e => set("email", e.target.value)} /></FormField>
                <FormField label="Phone" htmlFor="ob-phone"><Input id="ob-phone" type="tel" value={f.phone} onChange={e => set("phone", e.target.value)} /></FormField>
                <FormField label="Job title" htmlFor="ob-title"><Input id="ob-title" value={f.title} onChange={e => set("title", e.target.value)} /></FormField>
                <FormField label="Role" htmlFor="ob-role" required help="Sets what they can open in OpsHub." error={tried && !f.role ? "Choose a role." : undefined}>
                  <Select value={f.role} onValueChange={v => set("role", v)}>
                    <SelectTrigger id="ob-role"><SelectValue placeholder="Select role" /></SelectTrigger>
                    <SelectContent>{ROLES_LIST.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                  </Select>
                </FormField>
                <FormField label="Department" htmlFor="ob-dept" required error={tried && !f.department ? "Choose a department." : undefined}>
                  <Select value={f.department} onValueChange={v => set("department", v)}>
                    <SelectTrigger id="ob-dept"><SelectValue placeholder="Select department" /></SelectTrigger>
                    <SelectContent>{DEPARTMENTS_LIST.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                  </Select>
                </FormField>
                <FormField label="Manager" htmlFor="ob-manager">
                  <Select value={f.manager || NO_MANAGER} onValueChange={v => set("manager", v === NO_MANAGER ? "" : v)}>
                    <SelectTrigger id="ob-manager"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_MANAGER}>No manager</SelectItem>
                      {managers.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField label="Joined" help="Probation end moves to 3 months after this.">
                  <DatePicker value={f.joined} ariaLabel="Joined" onChange={v => setF(prev => ({ ...prev, joined: v, probationEndDate: addMonthsISO(3, v || undefined) }))} />
                </FormField>
                <FormField label="Probation ends"><DatePicker value={f.probationEndDate} onChange={v => set("probationEndDate", v)} ariaLabel="Probation ends" /></FormField>
                <FormField label="Date of birth"><DatePicker value={f.birthDate} onChange={v => set("birthDate", v)} ariaLabel="Date of birth" max={todayISO()} /></FormField>
                <FormField label="Monthly salary (EGP)" htmlFor="ob-salary">
                  <Input id="ob-salary" type="number" inputMode="numeric" min={0} value={f.salary} onChange={e => set("salary", e.target.value)} />
                </FormField>
                <FormField label="Address" htmlFor="ob-address" className="sm:col-span-2"><Input id="ob-address" value={f.address} onChange={e => set("address", e.target.value)} /></FormField>
                <div className="flex items-center gap-2 sm:col-span-2">
                  <Checkbox id="ob-show-salary" checked={f.showSalary} onCheckedChange={v => set("showSalary", v === true)} />
                  <label htmlFor="ob-show-salary" className="text-sm text-primary">Show salary on the employee&apos;s own profile</label>
                </div>
              </div>
              {tried && missing.length > 0 && <p role="alert" className="text-sm text-danger-700 dark:text-rose-300">Still needed: {missing.join(", ")}.</p>}
              {error && <p role="alert" className="text-sm text-danger-700 dark:text-rose-300">{error}</p>}
              <DialogFooter className="items-center sm:justify-between">
                <p className="text-xs text-muted">Next: send the welcome link from here.</p>
                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                  <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                  <Button type="submit"><UserPlus aria-hidden className="h-4 w-4" /> Create employee profile</Button>
                </div>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
