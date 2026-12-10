"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { saveDepartment, type Department } from "@/lib/departments-store";
import type { Employee } from "@/lib/employees-store";

/** Group membership for one user. The group matching their department is automatic. */
export function ManageGroupsModal({ emp, depts, onChanged, onClose }: {
  emp: Employee;
  depts: Department[];
  onChanged: () => void;
  onClose: () => void;
}) {
  const autoGroup = depts.find(d => d.name.toLowerCase() === emp.department.toLowerCase());
  const autoId = autoGroup?.id ?? null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Manage Groups</h3>
            <p className="text-xs text-slate-400 mt-0.5">{emp.name}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-2">
          {depts.length === 0 && <p className="text-sm text-slate-400">No groups yet. Create them in the Departments tab first.</p>}
          {depts.map(dept => {
            const isAuto = dept.id === autoId;
            const isMember = dept.memberIds.includes(emp.id);
            return (
              <label key={dept.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${isMember ? "border-brand-700 bg-brand-50 dark:border-brand-300/50 dark:bg-brand-800" : "border-brand-100 hover:border-brand-700/40 dark:border-slate-700"}`}>
                <input type="checkbox" checked={isMember} disabled={isAuto}
                  onChange={() => {
                    const updated = isMember
                      ? { ...dept, memberIds: dept.memberIds.filter(id => id !== emp.id) }
                      : { ...dept, memberIds: [...dept.memberIds, emp.id] };
                    saveDepartment(updated); onChanged();
                  }}
                  className="h-4 w-4 accent-brand-700" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{dept.name}</p>
                  {isAuto && <p className="text-xs text-brand-700 dark:text-brand-300">Auto-assigned (department match)</p>}
                </div>
              </label>
            );
          })}
        </div>
        <div className="mt-5 flex justify-end">
          <Button onClick={onClose} className="bg-brand-700 text-white hover:bg-brand-800">Done</Button>
        </div>
      </div>
    </div>
  );
}
