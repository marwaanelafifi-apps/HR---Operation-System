"use client";

import { useEffect, useState } from "react";
import { UserPlus, CheckCircle2, AlertCircle, Link as LinkIcon } from "lucide-react";
import { loadEmployees, type Employee } from "@/lib/employees-store";
import { loadEmployeeDocs } from "@/lib/employee-documents-store";

// ── New Hires Panel ──────────────────────────────────────────────────────────

type NewHireRow = {
  emp: Employee;
  welcomeUsed: boolean;
  pendingDocs: number;
  totalDocs: number;
};

export function NewHiresPanel() {
  const [hires, setHires] = useState<NewHireRow[]>([]);

  useEffect(() => {
    const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    const rows: NewHireRow[] = loadEmployees()
      .filter(e => {
        if (!e.joined && !e.createdAt) return false;
        const joinMs = new Date(e.joined || e.createdAt || "").getTime();
        return !isNaN(joinMs) && now - joinMs < THIRTY_DAYS;
      })
      .map(emp => {
        let pendingDocs = 0, totalDocs = 0;
        try {
          const docs = loadEmployeeDocs(emp.id);
          totalDocs = docs.length;
          pendingDocs = docs.filter(d => d.status === "pending" || d.status === "requested").length;
        } catch { /* ok */ }
        return { emp, welcomeUsed: !!emp.welcomeTokenUsedAt, pendingDocs, totalDocs };
      })
      .sort((a, b) => (b.emp.joined || b.emp.createdAt || "").localeCompare(a.emp.joined || a.emp.createdAt || ""));

    setHires(rows);
  }, []);

  if (hires.length === 0) return null;

  return (
    <div className="mb-6 rounded-2xl border border-teal-200 bg-teal-50/60 p-4 dark:border-teal-800 dark:bg-teal-950/20">
      <div className="mb-3 flex items-center gap-2">
        <UserPlus className="h-4 w-4 text-teal-700 dark:text-teal-400" />
        <h3 className="text-sm font-bold text-teal-900 dark:text-teal-100">New Hires — Last 30 Days</h3>
        <span className="ml-auto rounded-full bg-teal-100 px-2 py-0.5 text-xs font-semibold text-teal-700 dark:bg-teal-900/50 dark:text-teal-300">{hires.length}</span>
      </div>
      <div className="space-y-2">
        {hires.map(({ emp, welcomeUsed, pendingDocs, totalDocs }) => (
          <div key={emp.id} className="flex items-center gap-3 rounded-xl border border-teal-100 bg-white px-3 py-2 dark:border-teal-900 dark:bg-slate-900/60">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{emp.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{emp.role}{emp.department ? ` · ${emp.department}` : ""}</p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              {welcomeUsed ? (
                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Logged in
                </span>
              ) : (
                <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <AlertCircle className="h-3.5 w-3.5" /> Not yet
                </span>
              )}
              <span className="text-slate-300 dark:text-slate-600">|</span>
              {pendingDocs > 0 ? (
                <span className="font-semibold text-rose-600 dark:text-rose-400">{pendingDocs}/{totalDocs} docs</span>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">{totalDocs} docs ✓</span>
              )}
            </div>
            <a
              href={`/profile?employeeId=${emp.id}`}
              className="flex items-center gap-1 rounded-lg border border-teal-200 px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 dark:border-teal-800 dark:text-teal-400 dark:hover:bg-teal-900/40"
            >
              <LinkIcon className="h-3 w-3" /> View
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
