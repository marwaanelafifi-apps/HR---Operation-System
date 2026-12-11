"use client";

import { RefreshCw, X } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { loadEmployees, generateEmployeeCode, type Employee } from "@/lib/employees-store";

/** Edit profile modal (moved from employee-profile.tsx unchanged). */
export function EditProfileDialog({ emp, employeeId, infoForm, setInfoForm, setEditInfo, saveInfo }: {
  emp: Employee;
  employeeId: string;
  infoForm: Partial<Employee>;
  setInfoForm: Dispatch<SetStateAction<Partial<Employee>>>;
  setEditInfo: (open: boolean) => void;
  saveInfo: () => void;
}) {
  return (
    <>
      {/* ── Edit info modal ── */}
      {(

        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-10" onClick={() => setEditInfo(false)}>
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Edit profile — {emp.name}</h3>
              <button onClick={() => setEditInfo(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Employee Code + generate */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Employee Code</label>
                <div className="flex gap-2">
                  <input value={infoForm.employeeCode ?? ""}
                    onChange={e => setInfoForm(p => ({ ...p, employeeCode: e.target.value }))}
                    placeholder="EMP-001"
                    className="min-w-0 flex-1 rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
                  <button type="button"
                    onClick={() => setInfoForm(p => ({ ...p, employeeCode: generateEmployeeCode() }))}
                    className="shrink-0 rounded-xl border border-brand-100 px-2.5 py-2 text-slate-500 hover:border-brand-700 hover:text-brand-700 transition dark:border-slate-700 dark:hover:border-brand-300 dark:hover:text-brand-300"
                    title="Auto-generate code">
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Name */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Employee Name</label>
                <input value={infoForm.name ?? emp.name}
                  onChange={e => setInfoForm(p => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>

              {/* Title */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Title</label>
                <input value={infoForm.title ?? ""}
                  onChange={e => setInfoForm(p => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Senior Broker"
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>

              {/* Direct Manager */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Direct Manager</label>
                <select value={infoForm.manager ?? ""}
                  onChange={e => setInfoForm(p => ({ ...p, manager: e.target.value }))}
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                  <option value="">— None —</option>
                  {loadEmployees().filter(e => e.id !== employeeId).map(e => (
                    <option key={e.id} value={e.name}>{e.name} ({e.role})</option>
                  ))}
                </select>
              </div>

              {/* Email */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Email Address</label>
                <input type="email" value={infoForm.email ?? ""}
                  onChange={e => setInfoForm(p => ({ ...p, email: e.target.value }))}
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>

              {/* Phone */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Phone Number</label>
                <input value={infoForm.phone ?? ""}
                  onChange={e => setInfoForm(p => ({ ...p, phone: e.target.value }))}
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>

              {/* Address — full width */}
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Address</label>
                <input value={infoForm.address ?? ""}
                  onChange={e => setInfoForm(p => ({ ...p, address: e.target.value }))}
                  placeholder="Residential or work address"
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>

              {/* Hiring Date */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Hiring Date</label>
                <DatePicker value={infoForm.joined ?? ""} onChange={v => setInfoForm(p => ({ ...p, joined: v }))} />
              </div>

              {/* Probation End Date */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Probation End Date</label>
                <DatePicker
                  value={infoForm.probationEndDate ?? emp.probationEndDate ?? ""}
                  onChange={v => setInfoForm(p => ({ ...p, probationEndDate: v || undefined }))}
                />
              </div>

              {/* Salary */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Monthly Salary (EGP)</label>
                <input type="number" value={infoForm.salary ?? ""}
                  onChange={e => setInfoForm(p => ({ ...p, salary: e.target.value ? Number(e.target.value) : undefined }))}
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>

              {/* Salary visibility toggle — full width */}
              <div className="col-span-2">
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-brand-100 p-3 dark:border-slate-700">
                  <input type="checkbox"
                    checked={infoForm.showSalaryToEmployee ?? false}
                    onChange={e => setInfoForm(p => ({ ...p, showSalaryToEmployee: e.target.checked }))}
                    className="mt-0.5 accent-brand-700" />
                  <div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Show salary to employee</p>
                    <p className="text-xs text-slate-400">When enabled, the employee can see their monthly salary on their own profile page.</p>
                  </div>
                </label>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditInfo(false)}>Cancel</Button>
              <Button onClick={saveInfo} className="bg-brand-700 text-white hover:bg-brand-800">Save changes</Button>
            </div>
          </div>
        </div>
      )}

    </>
  );
}
