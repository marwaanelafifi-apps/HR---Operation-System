"use client";

import { useEffect, useState } from "react";
import { useIdentity } from "@/components/identity-context";
import { hasPermission } from "@/lib/permissions-store";
import { AuditTrailTab } from "@/components/admin/audit/audit-trail-tab";
import { DepartmentsTab } from "@/components/admin/departments/departments-tab";
import { LocksTab } from "@/components/admin/locks/locks-tab";
import { KnowledgeSubmissionsTab } from "@/components/admin/projects/projects-tab";
import { PermissionsTab } from "@/components/admin/roles/roles-tab";
import { UsersTab } from "@/components/admin/users/users-tab";
import { ZonesTab } from "@/components/admin/zones/zones-tab";

type Tab = "zones" | "locks" | "permissions" | "users" | "departments" | "projects" | "audit";

const ADMIN_TABS: [Tab, string][] = [["zones", "Zones"], ["locks", "Locks"], ["permissions", "Roles"], ["users", "Users"], ["departments", "Departments"], ["projects", "Projects in Market"], ["audit", "Audit Trail"]];

export function AdminPanel() {
  const { employeeRole } = useIdentity();
  // Zones are behind the Admin › Roles switch "Manage zones".
  const visibleTabs = ADMIN_TABS.filter(([key]) => key !== "zones" || hasPermission(employeeRole, "manage_zones"));
  const [requested, setTab] = useState<Tab>("zones");
  const tab: Tab = visibleTabs.some(([key]) => key === requested) ? requested : visibleTabs[0][0];

  // Honor ?tab=<key> on first mount so notifications and inbound links can land on a specific tab.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const q = new URLSearchParams(window.location.search).get("tab");
    if (q && ADMIN_TABS.some(([key]) => key === q)) setTab(q as Tab);
  }, []);

  return (
    <div>
      {/* Tab bar */}
      <div className="mb-6 flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-brand-100 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900 w-fit">
        {visibleTabs.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${tab === key ? "bg-brand-700 text-white shadow-sm" : "text-slate-500 hover:text-brand-700 dark:text-slate-400"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "zones" && <ZonesTab />}
      {tab === "locks" && <LocksTab />}
      {tab === "permissions" && <PermissionsTab />}
      {tab === "users" && <UsersTab />}
      {tab === "departments" && <DepartmentsTab />}
      {tab === "projects" && <KnowledgeSubmissionsTab />}
      {tab === "audit" && <AuditTrailTab />}
    </div>
  );
}
