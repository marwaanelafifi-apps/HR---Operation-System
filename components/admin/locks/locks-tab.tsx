"use client";

import { useState } from "react";
import { useIdentity } from "@/components/identity-context";
import { hasPermission } from "@/lib/permissions-store";
import { AssessmentLocksTab } from "@/components/admin/locks/assessment-locks";
import { AttendanceTab } from "@/components/admin/locks/attendance-locks";

/* ── Locks (combined Attendance + Assessment) ── */
const LOCK_TYPES = [["attendance", "Attendance Locks"], ["assessment", "Assessment Locks"]] as const;
type LockType = typeof LOCK_TYPES[number][0];

export function LocksTab() {
  const { employeeRole } = useIdentity();
  // Attendance locks are behind the Admin › Roles switch "Unlock employee attendance".
  const visibleTypes = LOCK_TYPES.filter(([key]) => key !== "attendance" || hasPermission(employeeRole, "unlock_attendance"));
  const [requested, setLockType] = useState<LockType>("attendance");
  const lockType: LockType = visibleTypes.some(([key]) => key === requested) ? requested : visibleTypes[0][0];
  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-base font-semibold text-slate-950 dark:text-white">Locks</h2>
        <p className="mt-1 text-sm text-slate-500">Manage attendance location overrides and assessment locks.</p>
      </div>
      <div className="flex gap-1 w-fit rounded-xl border border-brand-100 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
        {visibleTypes.map(([key, label]) => (
          <button key={key} onClick={() => setLockType(key)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${lockType === key ? "bg-brand-700 text-white shadow-sm" : "text-slate-500 hover:text-brand-700 dark:text-slate-400"}`}>
            {label}
          </button>
        ))}
      </div>
      {lockType === "attendance" && <AttendanceTab />}
      {lockType === "assessment" && <AssessmentLocksTab />}
    </div>
  );
}
