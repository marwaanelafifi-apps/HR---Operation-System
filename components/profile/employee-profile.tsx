"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Lock, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useIdentity } from "@/components/identity-context";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LOGIN_MANAGER_ROLES, docProgress, parseProfileTab, profileTabQuery, profileTabs, type ProfileTab } from "@/lib/employee-profile";
import { profileAccess } from "@/lib/profile-access";
import { canAccessRoute } from "@/lib/access";
import { probationState } from "@/lib/hr-employees";
import { loadEmployees, type Employee } from "@/lib/employees-store";
import { loadEmployeeDocs, onEmployeeDocsChanged, requestDoc, type EmployeeDocument } from "@/lib/employee-documents-store";
import { ProfileHeader } from "./profile-header";
import { PanelLevelContext } from "@/components/recruitment/ui";
import { DocumentsSection } from "./documents-section";
import { EditProfileDialog } from "./edit-profile-dialog";
import { ProbationPanel } from "./probation-panel";
import { ActivityTab, AttendanceTab, OverviewTab, RequestsTab } from "./profile-tabs";

/**
 * Employee profile: header card with actions, then Overview / Documents / Attendance / Requests
 * (+ Probation / Activity for HR). What shows follows lib/profile-access: the HR view for people-
 * data roles, work information only for a Sales Manager's team, the own view for oneself.
 */
export function EmployeeProfile({ employeeId }: { employeeId: string }) {
  const identity = useIdentity();
  const isSelf = identity.employeeId === employeeId;
  const [emp, setEmp] = useState<Employee | null | undefined>(undefined);
  const [docs, setDocs] = useState<EmployeeDocument[]>([]);
  const [editing, setEditing] = useState(false);

  const refresh = useCallback(() => {
    const e = loadEmployees().find(x => x.id === employeeId) ?? null;
    setEmp(e);
    setDocs(e ? loadEmployeeDocs(employeeId) : []);
  }, [employeeId]);

  useEffect(() => { refresh(); return onEmployeeDocsChanged(refresh); }, [refresh]);

  // A8: the selected tab lives in ?tab= (a reload or a shared link opens the same tab; tabs this
  // viewer cannot see fall back to Overview).
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const access = emp ? profileAccess(identity, emp) : null;
  const hrView = !!access?.hrTools;

  if (emp === undefined) return <div className="space-y-3" aria-busy="true" aria-label="Loading profile"><Skeleton className="h-40 w-full" /><Skeleton className="h-64 w-full" /></div>;
  if (emp === null) {
    return <EmptyState className="rounded-lg border border-border bg-surface-card" icon={<UserX className="h-8 w-8" aria-hidden />}
      title="Employee not found" description="They may have been removed. Open HR › Employees to find someone else." />;
  }
  if (!access?.canOpen) {
    return <EmptyState className="rounded-lg border border-border bg-surface-card" icon={<Lock className="h-8 w-8" aria-hidden />}
      title="You can't open this profile" description="Profiles are open to the person, HR, and a Sales Manager for their own team."
      action={<Button asChild variant="outline"><Link href="/profile">Open my profile</Link></Button>} />;
  }

  const progress = docProgress(docs);
  const workOnly = access.level === "team";
  const tabs = profileTabs(hrView, workOnly);
  const tab = parseProfileTab(searchParams.get("tab"), hrView, workOnly);
  const setTab = (next: ProfileTab) => { const q = profileTabQuery(searchParams.toString(), next); router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false }); };
  const count = (k: ProfileTab) => k === "documents" && hrView && progress.toReview > 0 ? progress.toReview
    : k === "documents" && !hrView && progress.withEmployee > 0 ? progress.withEmployee
    : k === "probation" && (probationState(emp) === "ending" || probationState(emp) === "ended") ? 1 : 0;

  return (
    <div className="space-y-4">
      <ProfileHeader emp={emp} hrView={hrView} isSelf={isSelf} canManageLogins={LOGIN_MANAGER_ROLES.includes(identity.employeeRole)}
        showCode={access.personal} backToEmployees={!isSelf && canAccessRoute("/hr", identity.employeeRole)}
        pendingDocs={progress.toRequest} onEdit={() => setEditing(true)} refresh={refresh}
        onRequestAll={() => { docs.filter(d => d.status === "pending").forEach(d => requestDoc(emp.id, d.id, identity.employeeName)); refresh(); }} />

      {/* HR view: the name is the h1, so section headings are h2 (own view: h1 page, h2 name, h3 sections). */}
      <PanelLevelContext.Provider value={isSelf ? 3 : 2}>
      <Tabs value={tab} onValueChange={v => setTab(v as ProfileTab)} className="space-y-4">
        <div className="-mx-1 overflow-x-auto px-1">
          <TabsList aria-label="Profile sections" className="min-w-max">
            {tabs.map(t => (
              <TabsTrigger key={t.key} value={t.key} className="gap-1.5">
                {t.label}
                {count(t.key) > 0 && <span className="rounded-full bg-warning-50 px-1.5 text-xs font-semibold tabular-nums text-warning-700 dark:bg-amber-950 dark:text-amber-300">
                  {t.key === "probation" ? "Due" : count(t.key)}<span className="sr-only">{t.key === "documents" ? (hrView ? " to review" : " requested") : ""}</span>
                </span>}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="overview" className="mt-0"><OverviewTab emp={emp} hrView={hrView} access={access} viewerName={identity.employeeName} /></TabsContent>
        {access.idAndDocuments && <TabsContent value="documents" className="mt-0"><DocumentsSection emp={emp} docs={docs} hrView={hrView} viewerName={identity.employeeName} refresh={refresh} /></TabsContent>}
        {access.records && <TabsContent value="attendance" className="mt-0"><AttendanceTab emp={emp} isSelf={isSelf} hrView={hrView} /></TabsContent>}
        {access.records && <TabsContent value="requests" className="mt-0"><RequestsTab emp={emp} isSelf={isSelf} hrView={hrView} /></TabsContent>}
        {hrView && <TabsContent value="probation" className="mt-0"><ProbationPanel emp={emp} refresh={refresh} /></TabsContent>}
        {hrView && <TabsContent value="activity" className="mt-0"><ActivityTab emp={emp} docs={docs} /></TabsContent>}
      </Tabs>
      </PanelLevelContext.Provider>

      {hrView && <EditProfileDialog emp={emp} open={editing} onOpenChange={setEditing} onSaved={refresh} />}
    </div>
  );
}
