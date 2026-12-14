"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { UnsavedGuardContext, type UnsavedGuard } from "@/components/admin/shared/unsaved-guard";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HR_TABS, hrTabQuery, parseHRTab, type HRTab } from "@/lib/hr-tabs";
import { toRequestItems } from "@/lib/hr-request-items";
import { loadRequests, onRequestsChanged } from "@/lib/requests-store";
import { loadHRRequests, onHRRequestsChanged } from "@/lib/hr-requests-store";
import { EmployeesTab } from "@/components/hr/employees/employees-tab";
import { HolidaysTab } from "@/components/hr/holidays/holidays-tab";
import { OfficeScheduleTab } from "@/components/hr/office-schedule/office-schedule-tab";
import { HRApprovalsTab } from "@/components/hr/approvals/approvals-tab";
import { AnnouncementsWorkspace } from "@/components/announcements-workspace";
import { JobApplicationsWorkspace } from "@/components/job-applications-workspace";

const PANELS: Record<HRTab, () => ReactNode> = {
  employees: () => <EmployeesTab />,
  recruitment: () => <JobApplicationsWorkspace />,
  approvals: () => <HRApprovalsTab />,
  "office-schedule": () => <OfficeScheduleTab />,
  holidays: () => <HolidaysTab />,
  announcements: () => <AnnouncementsWorkspace embedded />,
};

/** Requests waiting for HR, shown on the Approvals tab (the sidebar badge counts the same thing). */
function useWaitingCount(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const refresh = () => {
      const { excuses } = loadRequests();
      const { vacations, letters } = loadHRRequests();
      setN(toRequestItems({ vacations, excuses, letters }).filter(i => i.data.status === "pending").length);
    };
    refresh();
    const a = onRequestsChanged(refresh);
    const b = onHRRequestsChanged(refresh);
    return () => { a(); b(); };
  }, []);
  return n;
}

/**
 * HR (/hr). The tab lives in `?tab=` (Back, refresh, notifications and shared links land on the
 * same tab); below 768 px the tab strip becomes a Select. Only the open tab is mounted, and a tab
 * with unsaved edits asks before it is left. Same pattern as Settings.
 */
export function HRWorkspace() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<HRTab>(() => parseHRTab(searchParams.get("tab")));
  const waiting = useWaitingCount();

  useEffect(() => { setTab(parseHRTab(searchParams.get("tab"))); }, [searchParams]);

  const dirtyRef = useRef(false);
  const [pendingTab, setPendingTab] = useState<HRTab | null>(null);

  const go = useCallback((next: HRTab) => {
    dirtyRef.current = false;
    setTab(next);
    router.replace(`${pathname}?${hrTabQuery(searchParams.toString(), next)}`, { scroll: false });
  }, [pathname, router, searchParams]);

  const changeTab = useCallback((value: string) => {
    const next = parseHRTab(value);
    if (next === tab) return;
    if (dirtyRef.current) setPendingTab(next);
    else go(next);
  }, [go, tab]);

  const guard = useMemo<UnsavedGuard>(() => ({ setDirty: d => { dirtyRef.current = d; }, goToTab: t => changeTab(t) }), [changeTab]);
  const label = (t: (typeof HR_TABS)[number]) => (t.key === "approvals" && waiting > 0 ? `${t.label} (${waiting} waiting)` : t.label);

  return (
    <div className="pb-8">
      <PageHeader title="HR" description="People, requests and the office rules attendance runs on. Changes are saved in this browser only." />

      <UnsavedGuardContext.Provider value={guard}>
        <Tabs value={tab} onValueChange={changeTab}>
          <div className="mb-4 md:hidden">
            <Select value={tab} onValueChange={changeTab}>
              <SelectTrigger aria-label="HR section" className="h-11 text-base"><SelectValue /></SelectTrigger>
              <SelectContent>
                {HR_TABS.map(t => <SelectItem key={t.key} value={t.key}>{label(t)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <TabsList aria-label="HR sections" className="mb-4 hidden h-auto flex-wrap justify-start gap-1 md:inline-flex">
            {HR_TABS.map(t => (
              <TabsTrigger key={t.key} value={t.key} className="gap-1.5 px-3.5">
                {t.label}
                {t.key === "approvals" && waiting > 0 && (
                  <span className="rounded-full bg-brand-700 px-1.5 text-xs font-semibold tabular-nums text-white dark:bg-brand-300 dark:text-brand-950">
                    {waiting}<span className="sr-only"> waiting</span>
                  </span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>

          {HR_TABS.map(t => (
            <TabsContent key={t.key} value={t.key} className="mt-0">
              {t.key !== "recruitment" && <p className="mb-5 text-pretty text-sm text-secondary"><bdi>{t.description}</bdi></p>}
              {tab === t.key && PANELS[t.key]()}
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
