"use client";

import { todayISO, nameInitials } from "@/lib/format";
import { useEffect, useState } from "react";
import { useIdentity } from "@/components/identity-context";
import { Plus, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { loadEmployees, addEmployee, ROLES_LIST, type Employee, DEPARTMENTS_LIST } from "@/lib/employees-store";
import { logAuditEvent } from "@/lib/audit-log";
import { EmployeeProfile } from "@/components/employee-profile";

// ── HR Profiles Tab ───────────────────────────────────────────────────────────

const EMPTY_PROFILE = {
  name: "", role: "Broker" as string, department: "Sales" as string,
  title: "", employeeCode: "", phone: "", email: "", address: "", joined: "",
  manager: "", salary: undefined as number | undefined,
};

export function HRProfilesTab() {
  const identity = useIdentity();
  const [emps, setEmps] = useState<Employee[]>([]);
  const [selected, setSelected] = useState<Employee | null>(null);
  const [search, setSearch] = useState("");
  const [addModal, setAddModal] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_PROFILE });
  const [depts, setDepts] = useState<string[]>([]);

  function refresh() {
    const all = loadEmployees();
    setEmps(all);
    return all;
  }

  useEffect(() => {
    const all = refresh();
    if (all.length > 0) setSelected(all[0]);
    import("@/lib/departments-store").then(m => {
      const ds = m.loadDepartments();
      setDepts(ds.length > 0 ? ds.map((d: { name: string }) => d.name) : [...DEPARTMENTS_LIST]);
    });
  }, []);

  function openAdd() {
    import("@/lib/employees-store").then(({ generateEmployeeCode }) => {
      setForm({ ...EMPTY_PROFILE, employeeCode: generateEmployeeCode(), joined: todayISO() });
    });
    setAddModal(true);
  }

  function handleCreate() {
    if (!form.name.trim()) return;
    const created = addEmployee({
      name: form.name.trim(), role: form.role, department: form.department,
      status: "Active", email: form.email, location: form.address || "",
      joined: form.joined, title: form.title || undefined,
      employeeCode: form.employeeCode || undefined,
      phone: form.phone || undefined, address: form.address || undefined,
      manager: form.manager || undefined, salary: form.salary,
    });
    logAuditEvent({
      category: "admin", action: "employee_created",
      actorId: identity.employeeId, actorName: identity.employeeName,
      subjectId: created.id, subjectName: created.name,
      description: `Employee profile created: ${created.name}`,
      details: `${created.role}${created.department ? ` · ${created.department}` : ""}${created.employeeCode ? ` · ${created.employeeCode}` : ""}`,
    });
    const all = refresh();
    setSelected(all.find(e => e.id === created.id) ?? null);
    setAddModal(false);
  }

  const inp = (label: string, key: keyof typeof EMPTY_PROFILE, placeholder = "") => (
    <div>
      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</label>
      <input value={(form[key] as string) ?? ""} placeholder={placeholder}
        onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}
        className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
    </div>
  );

  const visible = emps.filter(e => {
    if (!search) return true;
    const q = search.toLowerCase();
    return [e.name, e.role, e.department, e.employeeCode ?? ""].join(" ").toLowerCase().includes(q);
  });

  return (
    <div className="space-y-0">
      <div className="flex h-[calc(100vh-17rem)] min-h-[500px] overflow-hidden rounded-2xl border border-brand-100 dark:border-slate-800">
        {/* Left: employee list */}
        <div className="flex w-72 shrink-0 flex-col border-r border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900">
          {/* Search + Add */}
          <div className="p-3 border-b border-brand-100 dark:border-slate-800 space-y-2">
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employees…"
              className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
            <button onClick={openAdd}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand-700/40 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:border-brand-300/30 dark:text-brand-300 dark:hover:bg-brand-800 transition">
              <Plus className="h-3.5 w-3.5" /> Add employee
            </button>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-brand-100 dark:divide-slate-800">
            {visible.map(emp => {
              const isActive = selected?.id === emp.id;
              const initials = nameInitials(emp.name);
              return (
                <button key={emp.id} onClick={() => setSelected(emp)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-left transition ${isActive ? "bg-brand-50 dark:bg-brand-800" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"}`}>
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-700 text-xs font-bold text-white">
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-semibold truncate ${isActive ? "text-brand-700 dark:text-brand-300" : "text-slate-800 dark:text-slate-200"}`}>{emp.name}</p>
                    <p className="text-xs text-slate-400 truncate">{emp.role}</p>
                  </div>
                  {emp.employeeCode && (
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{emp.employeeCode}</span>
                  )}
                </button>
              );
            })}
            {visible.length === 0 && (
              <p className="p-6 text-center text-sm text-slate-400">No employees found.</p>
            )}
          </div>
        </div>

        {/* Right: profile detail */}
        <div className="flex-1 overflow-y-auto bg-brand-25 p-6 dark:bg-slate-950">
          {selected ? (
            <EmployeeProfile
              key={selected.id}
              employeeId={selected.id}
              viewerRole="admin"
              viewerName="HR Admin"
              canSeeSalary
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              Select an employee to view their profile.
            </div>
          )}
        </div>
      </div>

      {/* Add employee profile modal */}
      {addModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-10" onClick={() => setAddModal(false)}>
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">New employee profile</h3>
              <button onClick={() => setAddModal(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {/* Employee Code */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Employee Code</label>
                <div className="flex gap-2">
                  <input value={form.employeeCode} placeholder="EMP-001"
                    onChange={e => setForm(p => ({ ...p, employeeCode: e.target.value }))}
                    className="min-w-0 flex-1 rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
                  <button type="button"
                    onClick={() => import("@/lib/employees-store").then(({ generateEmployeeCode }) => setForm(p => ({ ...p, employeeCode: generateEmployeeCode() })))}
                    className="shrink-0 rounded-xl border border-brand-100 px-2.5 py-2 text-slate-500 hover:border-brand-700 hover:text-brand-700 transition" title="Auto-generate">
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {/* Full Name */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Full Name *</label>
                <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Ahmed Khalil"
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
              {inp("Job Title", "title", "e.g. Senior Broker")}
              {/* Role */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Role</label>
                <select value={form.role} onChange={e => setForm(p => ({ ...p, role: e.target.value }))}
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                  {ROLES_LIST.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              {/* Department */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Department</label>
                <select value={form.department} onChange={e => setForm(p => ({ ...p, department: e.target.value }))}
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                  {(depts.length > 0 ? depts : [...DEPARTMENTS_LIST]).map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              {/* Direct Manager */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Direct Manager</label>
                <select value={form.manager} onChange={e => setForm(p => ({ ...p, manager: e.target.value }))}
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                  <option value="">— None —</option>
                  {emps.map(e => <option key={e.id} value={e.name}>{e.name} ({e.role})</option>)}
                </select>
              </div>
              {inp("Email Address", "email", "name@company.com")}
              {inp("Phone Number", "phone", "+20 1xx xxx xxxx")}
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Address</label>
                <input value={form.address} onChange={e => setForm(p => ({ ...p, address: e.target.value }))}
                  placeholder="Residential or work address"
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Hiring Date</label>
                <DatePicker value={form.joined} onChange={v => setForm(p => ({ ...p, joined: v }))} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Monthly Salary (EGP)</label>
                <input type="number" value={form.salary ?? ""}
                  onChange={e => setForm(p => ({ ...p, salary: e.target.value ? Number(e.target.value) : undefined }))}
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAddModal(false)}>Cancel</Button>
              <Button onClick={handleCreate} disabled={!form.name.trim()}
                className="bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-50">
                Create profile
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
