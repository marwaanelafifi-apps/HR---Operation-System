"use client";

import { useState, useEffect } from "react";
import { ClipboardCheck, Clock3, FileText, History, Palmtree } from "lucide-react";
import { ExcuseRequestForm } from "@/components/excuse-request-form";
import { VacationRequestForm } from "@/components/vacation-request-form";
import { HRLetterRequestForm } from "@/components/hr-letter-request-form";
import { HRRequestsHistory } from "@/components/hr-requests-history";
import { AttendanceWorkspace } from "@/components/attendance-workspace";
import { useIdentity } from "@/components/identity-context";
import { hasPermission, type PermissionKey } from "@/lib/permissions-store";

type Tab = "attendance" | "excuse" | "vacation" | "letter" | "history";

// `permission`: the Admin › Roles switch that must be on for the tab to show.
const TABS: { key: Tab; label: string; icon: React.ElementType; description: string; permission?: PermissionKey }[] = [
  { key: "attendance", label: "Attendance", icon: ClipboardCheck, description: "Check in and out, view your shift and records" },
  { key: "excuse", label: "Excuse Request", icon: Clock3, description: "Late arrival or early departure from your monthly balance", permission: "submit_excuse" },
  { key: "vacation", label: "Vacation Request", icon: Palmtree, description: "Annual leave or time-off request", permission: "submit_leave" },
  { key: "letter", label: "HR Letter", icon: FileText, description: "Employment certificates and official documents" },
  { key: "history", label: "My History", icon: History, description: "All your past requests and their decisions" },
];

export default function HRRequestsPage() {
  const { employeeName, employeeRole } = useIdentity();
  const [requested, setTab] = useState<Tab>("excuse");
  const visibleTabs = TABS.filter(t => !t.permission || hasPermission(employeeRole, t.permission));
  const tab: Tab = visibleTabs.some(t => t.key === requested) ? requested : visibleTabs[0].key;

  // Deep-link support: ?tab=attendance|excuse|vacation|letter|history
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("tab") as Tab | null;
    if (p && TABS.some(t => t.key === p)) setTab(p);
  }, []);

  return (
    <div className="pb-8">
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700 dark:text-brand-300">HR</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">HR & Attendance</h1>
        <p className="mt-1.5 text-sm text-slate-500">Check in, submit requests, and track your HR history in one place.</p>
      </header>

      {/* Tab selector */}
      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {visibleTabs.map(t => {
          const Icon = t.icon;
          const isActive = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${isActive ? "border-brand-700 bg-brand-50 dark:border-brand-300/60 dark:bg-brand-800" : "border-brand-100 bg-white hover:border-brand-700/40 dark:border-slate-800 dark:bg-slate-900"}`}
            >
              <div className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${isActive ? "bg-brand-700" : "bg-brand-25 dark:bg-slate-800"}`}>
                <Icon className={`h-4 w-4 ${isActive ? "text-white" : "text-brand-700 dark:text-brand-300"}`} />
              </div>
              <div className="min-w-0">
                <p className={`text-sm font-semibold ${isActive ? "text-brand-700 dark:text-brand-300" : "text-slate-900 dark:text-white"}`}>{t.label}</p>
                <p className="mt-0.5 text-xs leading-4 text-slate-500">{t.description}</p>
              </div>
            </button>
          );
        })}
      </div>

      {tab !== "history" && tab !== "attendance" && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-25 px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
          <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-amber-400" />
          <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
            <b className="text-slate-700 dark:text-slate-300">Prototype mode.</b> Requests are saved in this browser only. HR approval status is demo data.
          </p>
        </div>
      )}

      {tab === "attendance" && <AttendanceWorkspace />}
      {tab === "excuse" && <ExcuseRequestForm />}
      {tab === "vacation" && <VacationRequestForm />}
      {tab === "letter" && <HRLetterRequestForm />}
      {tab === "history" && <HRRequestsHistory employeeFilter={employeeName} showEmployeeColumn={false} />}
    </div>
  );
}
