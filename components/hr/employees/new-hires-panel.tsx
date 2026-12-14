"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, ChevronRight } from "lucide-react";
import { loadEmployees, type Employee } from "@/lib/employees-store";
import { loadEmployeeDocs } from "@/lib/employee-documents-store";
import { EmployeeAvatar, profileHref } from "./employees-list";

type NewHireRow = { emp: Employee; welcomeUsed: boolean; pendingDocs: number; totalDocs: number };

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

/** People who joined in the last 30 days: have they signed in, and which documents are still open. */
export function NewHiresPanel() {
  const [hires, setHires] = useState<NewHireRow[]>([]);

  useEffect(() => {
    const now = Date.now();
    setHires(loadEmployees()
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
        } catch { /* storage unavailable */ }
        return { emp, welcomeUsed: !!emp.welcomeTokenUsedAt, pendingDocs, totalDocs };
      })
      .sort((a, b) => (b.emp.joined || b.emp.createdAt || "").localeCompare(a.emp.joined || a.emp.createdAt || "")));
  }, []);

  if (hires.length === 0) return null;

  return (
    <section aria-labelledby="new-hires" className="rounded-lg border border-border bg-surface-card shadow-sm">
      <h2 id="new-hires" className="border-b border-border px-4 py-3 text-sm font-semibold text-primary">
        Joined in the last 30 days <span className="ml-1 font-normal tabular-nums text-muted">{hires.length}</span>
      </h2>
      <ul className="divide-y divide-border">
        {hires.map(({ emp, welcomeUsed, pendingDocs, totalDocs }) => (
          <li key={emp.id}>
            <Link href={profileHref(emp.id)} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 hover:bg-brand-25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 dark:hover:bg-slate-800">
              <span className="flex min-w-0 flex-1 items-center gap-3">
                <EmployeeAvatar emp={emp} className="h-8 w-8 text-xs" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-primary"><bdi>{emp.name}</bdi></span>
                  <span className="block truncate text-xs text-muted">{emp.role}{emp.department ? ` · ${emp.department}` : ""}</span>
                </span>
              </span>
              <span className="flex items-center gap-3 text-xs">
                {welcomeUsed
                  ? <span className="inline-flex items-center gap-1 text-success-700 dark:text-emerald-300"><CheckCircle2 aria-hidden className="h-3.5 w-3.5" /> Signed in</span>
                  : <span className="inline-flex items-center gap-1 text-warning-700 dark:text-amber-300"><AlertCircle aria-hidden className="h-3.5 w-3.5" /> Not signed in yet</span>}
                <span className={pendingDocs > 0 ? "font-semibold text-warning-700 dark:text-amber-300" : "text-muted"}>
                  {pendingDocs > 0 ? `${pendingDocs} of ${totalDocs} documents open` : `All ${totalDocs} documents in`}
                </span>
                <ChevronRight aria-hidden className="h-4 w-4 text-muted" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
