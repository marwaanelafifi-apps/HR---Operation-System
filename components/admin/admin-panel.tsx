"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useIdentity } from "@/components/identity-context";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { adminTabQuery, parseAdminTab, visibleAdminTabs, type AdminTab } from "@/lib/admin-tabs";
import { hasPermission } from "@/lib/permissions-store";
import { AuditTrailTab } from "@/components/admin/audit/audit-trail-tab";
import { DepartmentsTab } from "@/components/admin/departments/departments-tab";
import { LocksTab } from "@/components/admin/locks/locks-tab";
import { KnowledgeSubmissionsTab } from "@/components/admin/projects/projects-tab";
import { PermissionsTab } from "@/components/admin/roles/roles-tab";
import { TaskRulesTab } from "@/components/admin/task-rules/task-rules-tab";
import { UsersTab } from "@/components/admin/users/users-tab";
import { ZonesTab } from "@/components/admin/zones/zones-tab";

const PANELS: Record<AdminTab, () => ReactNode> = {
  users: () => <UsersTab />,
  permissions: () => <PermissionsTab />,
  departments: () => <DepartmentsTab />,
  audit: () => <AuditTrailTab />,
  zones: () => <ZonesTab />,
  locks: () => <LocksTab />,
  projects: () => <KnowledgeSubmissionsTab />,
  "task-rules": () => <TaskRulesTab />,
};

/**
 * Settings (/admin). The tab lives in `?tab=` so Back, refresh, notifications and shared links
 * land on the same tab. Below 768 px the tab strip becomes a Select so nothing scrolls sideways.
 * Only the open tab is mounted.
 */
export function AdminPanel() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { employeeRole } = useIdentity();
  const canManageZones = hasPermission(employeeRole, "manage_zones");
  const tabs = useMemo(() => visibleAdminTabs(canManageZones), [canManageZones]);
  const [tab, setTab] = useState<AdminTab>(() => parseAdminTab(searchParams.get("tab"), tabs));

  // Follow the URL when it changes underneath us (Back / Forward, notifications, redirects).
  useEffect(() => { setTab(parseAdminTab(searchParams.get("tab"), tabs)); }, [searchParams, tabs]);

  function changeTab(value: string) {
    const next = parseAdminTab(value, tabs);
    setTab(next);
    router.replace(`${pathname}?${adminTabQuery(searchParams.toString(), next)}`, { scroll: false });
  }

  return (
    <div className="pb-8">
      <PageHeader title="Settings" description="Users, roles and the rules OpsHub runs on. Changes are saved in this browser only." />

      <Tabs value={tab} onValueChange={changeTab}>
        <div className="mb-4 md:hidden">
          <Select value={tab} onValueChange={changeTab}>
            <SelectTrigger aria-label="Settings section" className="h-11 text-base">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {tabs.map(t => <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <TabsList aria-label="Settings sections" className="mb-4 hidden h-auto flex-wrap justify-start gap-1 md:inline-flex">
          {tabs.map(t => <TabsTrigger key={t.key} value={t.key} className="px-3.5">{t.label}</TabsTrigger>)}
        </TabsList>

        {tabs.map(t => (
          <TabsContent key={t.key} value={t.key} className="mt-0">
            <p className="mb-5 text-sm text-secondary">{t.description}</p>
            {PANELS[t.key]()}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
