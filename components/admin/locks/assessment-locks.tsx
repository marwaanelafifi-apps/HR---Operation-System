"use client";

import { fmtWeekdayDateYear } from "@/lib/format";
import { useEffect, useState } from "react";
import { loadAssessmentLocks, unlockAssessment, type AssessmentLock } from "@/lib/crm-store";
import { Lock, RefreshCw, Unlock } from "lucide-react";

/* ── Assessment Locks ── */
export function AssessmentLocksTab() {
  const [locks, setLocks] = useState<AssessmentLock[]>([]);

  function refresh() { setLocks(loadAssessmentLocks()); }

  useEffect(() => { refresh(); }, []);

  function handleUnlock(lock: AssessmentLock) {
    unlockAssessment(lock.employeeId, lock.taskId, lock.date);
    refresh();
  }

  function formatLockedAt(iso: string | undefined) {
    if (!iso) return "Unknown time";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "Unknown time";
    return d.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit", hour12: true });
  }

  const sorted = [...locks].sort((a, b) => (b.lockedAt ?? "").localeCompare(a.lockedAt ?? ""));

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Locked Assessments</h2>
          <p className="mt-1 text-sm text-slate-500">Users whose priority assessment was locked because they switched apps or tabs mid-task. Unlock to allow them to retry.</p>
        </div>
        <button onClick={refresh} className="flex shrink-0 items-center gap-1.5 rounded-xl border border-brand-100 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-brand-700 hover:text-brand-700 dark:border-slate-700 dark:text-slate-300">
          <RefreshCw className="h-3 w-3" /> Refresh
        </button>
      </div>

      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-brand-100 py-10 text-center dark:border-slate-700">
          <Lock className="mx-auto mb-3 h-8 w-8 text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-medium text-slate-500">No locked assessments</p>
          <p className="mt-1 text-xs text-slate-400">All users are free to submit their assessments.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-brand-100 dark:border-slate-800">
          {sorted.map((lock, idx) => (
            <div key={`${lock.employeeId}-${lock.taskId}-${lock.date}`}
              className={`flex items-center gap-4 px-5 py-4 ${idx < sorted.length - 1 ? "border-b border-brand-100 dark:border-slate-800" : ""}`}>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-950">
                <Lock className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {lock.employeeName || lock.employeeId}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lock.taskLabel || lock.taskId} · {fmtWeekdayDateYear(lock.date)}
                </p>
                <p className="text-xs text-rose-500">
                  Left screen at {formatLockedAt(lock.lockedAt)}
                </p>
              </div>
              <button
                onClick={() => handleUnlock(lock)}
                className="flex shrink-0 items-center gap-1.5 rounded-xl border border-brand-100 bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 transition hover:border-brand-700 hover:bg-brand-50 dark:border-slate-700 dark:bg-slate-900 dark:text-brand-300 dark:hover:border-brand-600 dark:hover:bg-brand-900"
              >
                <Unlock className="h-3 w-3" /> Unlock
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
