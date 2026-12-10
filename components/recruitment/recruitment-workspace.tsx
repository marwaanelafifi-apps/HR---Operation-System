"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useIdentity } from "@/components/identity-context";
import { loadApplications, loadLinks, onApplicationsChanged, applicationStats } from "@/lib/job-applications-store";
import type { JobApplication, ApplicationLink, ApplicationStatus } from "@/lib/job-applications-store";
import { STATUS_COLORS } from "./shared";
import { ApplicationsTab } from "./applications-list";
import { LinksTab } from "./links-tab";
import { ApplicationDetail } from "./application-detail";

// ── Main workspace ───────────────────────────────────────────────────────────

export function JobApplicationsWorkspace() {
  const { employeeId, employeeName, employeeRole } = useIdentity();
  const [apps, setApps] = useState<JobApplication[]>([]);
  const [links, setLinks] = useState<ApplicationLink[]>([]);
  const [tab, setTab] = useState<"applications" | "links">("applications");
  const [selectedApp, setSelectedApp] = useState<JobApplication | null>(null);
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "All">("All");
  const [positionFilter, setPositionFilter] = useState<string>("All");
  const [search, setSearch] = useState("");

  const reload = useCallback(() => {
    setApps(loadApplications());
    setLinks(loadLinks());
  }, []);

  useEffect(() => { reload(); return onApplicationsChanged(reload); }, [reload]);

  // Deep link (command palette): /hr?tab=recruitment&application=<id> opens that application once.
  const deepLinkHandled = useRef(false);
  useEffect(() => {
    if (deepLinkHandled.current || apps.length === 0) return;
    const id = new URLSearchParams(window.location.search).get("application");
    deepLinkHandled.current = true;
    const target = id ? apps.find(a => a.id === id) : undefined;
    if (target) setSelectedApp(target);
  }, [apps]);

  // Keep selected app in sync
  useEffect(() => {
    if (selectedApp) {
      const fresh = apps.find(a => a.id === selectedApp.id);
      if (fresh) setSelectedApp(fresh);
      else setSelectedApp(null);
    }
  }, [apps, selectedApp?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const positions = useMemo(() => {
    const titles = Array.from(new Set(apps.map(a => a.jobTitle).filter(Boolean)));
    return titles.sort();
  }, [apps]);

  const filtered = useMemo(() => {
    let list = apps;
    if (statusFilter !== "All") list = list.filter(a => a.status === statusFilter);
    if (positionFilter !== "All") list = list.filter(a => a.jobTitle === positionFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(a =>
        a.fullName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.phone.includes(q) ||
        a.jobTitle.toLowerCase().includes(q)
      );
    }
    return list.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  }, [apps, statusFilter, positionFilter, search]);

  const stats = useMemo(() => applicationStats(apps), [apps]);

  if (selectedApp) {
    return <ApplicationDetail app={selectedApp} onBack={() => setSelectedApp(null)} employeeId={employeeId} employeeName={employeeName} employeeRole={employeeRole} />;
  }

  return (
    <div className="space-y-6">
      {/* Stats tiles */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {([
          ["Total", stats.total, "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"],
          ["New", stats.new, STATUS_COLORS["New"]],
          ["Review", stats.underReview, STATUS_COLORS["Under Review"]],
          ["Interview", stats.interviewScheduled, STATUS_COLORS["Interview Scheduled"]],
          ["IV Done", stats.interviewDone, STATUS_COLORS["Interview Done"]],
          ["Exam", stats.examScheduled, STATUS_COLORS["Exam Scheduled"]],
          ["Accepted", stats.accepted, STATUS_COLORS["Accepted"]],
          ["Rejected", stats.rejected, STATUS_COLORS["Rejected"]],
        ] as [string, number, string][]).map(([label, count, cls]) => (
          <div key={label} className={`rounded-xl ${cls} px-3 py-2.5 text-center`}>
            <div className="text-lg font-bold">{count}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wide opacity-70">{label}</div>
          </div>
        ))}
      </div>

      {/* Tab bar */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        {(["applications", "links"] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-sm font-semibold capitalize transition ${tab === t ? "border-b-2 border-brand-700 text-brand-700" : "text-slate-500 hover:text-slate-700"}`}>
            {t === "applications" ? `Applications (${apps.length})` : `Links (${links.length})`}
          </button>
        ))}
      </div>

      {tab === "applications" ? (
        <ApplicationsTab
          apps={filtered}
          statusFilter={statusFilter}
          onStatusFilter={setStatusFilter}
          positionFilter={positionFilter}
          onPositionFilter={setPositionFilter}
          positions={positions}
          search={search}
          onSearch={setSearch}
          onSelect={setSelectedApp}
        />
      ) : (
        <LinksTab links={links} employeeId={employeeId} employeeName={employeeName} onReload={reload} />
      )}
    </div>
  );
}
