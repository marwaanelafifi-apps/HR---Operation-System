"use client";

import { useEffect, useState } from "react";
import { Building2, Calendar, Check, ClipboardList, Users, Megaphone } from "lucide-react";
import { HolidaysTab } from "@/components/hr/holidays/holidays-tab";
import { OfficeScheduleTab } from "@/components/hr/office-schedule/office-schedule-tab";
import { HRProfilesTab } from "@/components/hr/profiles/hr-profiles-tab";
import { HRApprovalsTab } from "@/components/hr/approvals/approvals-tab";
import { NewHiresPanel } from "@/components/hr/employees/new-hires-panel";
import { AnnouncementsWorkspace } from "@/components/announcements-workspace";
import { JobApplicationsWorkspace } from "@/components/job-applications-workspace";

type HRTab = "employees" | "office-schedule" | "holidays" | "announcements" | "recruitment" | "approvals";

const TABS: { key: HRTab; label: string; icon: typeof Users }[] = [
  { key: "employees",       label: "Employees",        icon: Users },
  { key: "office-schedule", label: "Office & Schedule", icon: Building2 },
  { key: "holidays",        label: "Holidays",          icon: Calendar },
  { key: "announcements",   label: "Announcements",     icon: Megaphone },
  { key: "recruitment",     label: "Recruitment",      icon: ClipboardList },
  { key: "approvals",       label: "Approvals",         icon: Check },
];

export function HRWorkspace() {
  const [tab, setTab] = useState<HRTab>("employees");

  // Honor ?tab=<key> on first mount so other pages (and redirected routes) can land on a specific tab.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const q = new URLSearchParams(window.location.search).get("tab");
    if (q && TABS.some(t => t.key === q)) setTab(q as HRTab);
  }, []);

  return (
    <div>
      {/* Tab bar */}
      <div className="mb-6 flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-brand-100 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900 w-fit">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${tab === key ? "bg-brand-700 text-white shadow-sm" : "text-slate-500 hover:text-brand-700 dark:text-slate-400"}`}>
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === "employees"       && <><NewHiresPanel /><HRProfilesTab /></>}
      {tab === "office-schedule" && <OfficeScheduleTab />}
      {tab === "holidays"        && <HolidaysTab />}
      {tab === "announcements"   && <div className="rounded-2xl border border-brand-100 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"><AnnouncementsWorkspace /></div>}
      {tab === "recruitment"     && <JobApplicationsWorkspace />}
      {tab === "approvals"       && <HRApprovalsTab />}
    </div>
  );
}
