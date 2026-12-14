"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useIdentity } from "@/components/identity-context";
import { UnsavedGuardContext, type UnsavedGuard } from "@/components/admin/shared/unsaved-guard";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
import { CompanyTab } from "@/components/admin/company/company-tab";

const PANELS: Record<AdminTab, () => ReactNode> = {
  users: () => <UsersTab />,
  permissions: () => <PermissionsTab />,
  departments: () => <DepartmentsTab />,
  audit: () => <AuditTrailTab />,
  zones: () => <ZonesTab />,
  locks: () => <LocksTab />,
  projects: () => <KnowledgeSubmissionsTab />,
  "task-rules": () => <TaskRulesTab />,
  company: () => <CompanyTab />,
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
  const canManageCompany = hasPermission(employeeRole, "users_manage");
  const tabs = useMemo(() => visibleAdminTabs(canManageZones, canManageCompany), [canManageZones, canManageCompany]);
  const [tab, setTab] = useState<AdminTab>(() => parseAdminTab(searchParams.get("tab"), tabs));

  // Follow the URL when it changes underneath us (Back / Forward, notifications, redirects).
  useEffect(() => { setTab(parseAdminTab(searchParams.get("tab"), tabs)); }, [searchParams, tabs]);

  const dirtyRef = useRef(false);
  const [pendingTab, setPendingTab] = useState<AdminTab | null>(null);

  const go = useCallback((next: AdminTab) => {
    dirtyRef.current = false;
    setTab(next);
    router.replace(`${pathname}?${adminTabQuery(searchParams.toString(), next)}`, { scroll: false });
  }, [pathname, router, searchParams]);

  // A tab with unsaved edits asks before it is left (its edits would be lost on unmount).
  const changeTab = useCallback((value: string) => {
    const next = parseAdminTab(value, tabs);
    if (next === tab) return;
    if (dirtyRef.current) setPendingTab(next);
    else go(next);
  }, [go, tab, tabs]);

  const guard = useMemo<UnsavedGuard>(() => ({ setDirty: d => { dirtyRef.current = d; }, goToTab: t => changeTab(t) }), [changeTab]);

  return (
    <div className="pb-8">
      <PageHeader title="Settings" description="Users, roles and the rules OpsHub runs on. Changes are saved in this browser only." />

      <UnsavedGuardContext.Provider value={guard}>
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
            <p className="mb-5 text-sm text-secondary"><bdi>{t.description}</bdi></p>
            {PANELS[t.key]()}
          </TabsContent>
        ))}
      </Tabs>
      </UnsavedGuardContext.Provider>

      <ConfirmDialog
        open={pendingTab !== null}
        onOpenChange={o => { if (!o) setPendingTab(null); }}
        title="Discard unsaved changes?"
        description="This tab has changes you haven't saved. Leaving it throws them away. Choose Cancel to go back and save them."
        confirmLabel="Discard and leave"
        variant="danger"
        onConfirm={() => { if (pendingTab) go(pendingTab); setPendingTab(null); }}
      />
    </div>
  );
}
