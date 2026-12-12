"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Check, Lock, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useIdentity } from "@/components/identity-context";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { hasPermission } from "@/lib/permissions-store";
import { docProgress, parseProfileTab, profileTabQuery, profileTabs, type ProfileTab } from "@/lib/employee-profile";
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
  // One visible confirmation after a change (request, receive, edit); the app has no toasts yet.
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => { if (!notice) return; const t = window.setTimeout(() => setNotice(null), 8000); return () => window.clearTimeout(t); }, [notice]);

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
  // Back to wherever the person came from; a profile opened from a shared link or a new tab has no
  // history inside the app, so it goes Home instead of leaving the app.
  const goBack = () => { if (window.history.length > 1) router.back(); else router.push("/"); };
  // Both dead ends keep the page's one h1 and offer a way back (Phase 6e A4).
  const wayBack = (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Button variant="outline" onClick={goBack}><ArrowLeft className="h-4 w-4" aria-hidden />Go back</Button>
      <Button asChild variant="ghost"><Link href="/profile">Open my profile</Link></Button>
    </div>
  );
  if (emp === null) {
    return (
      <div className="space-y-4">
        {!isSelf && <PageHeader title="Employee profile" />}
        <EmptyState className="rounded-lg border border-border bg-surface-card" icon={<UserX className="h-8 w-8" aria-hidden />}
          title="Employee not found" description="They may have been removed, or the link is out of date." action={wayBack} />
      </div>
    );
  }
  if (!access?.canOpen) {
    return (
      <div className="space-y-4">
        {!isSelf && <PageHeader title="Employee profile" />}
        <EmptyState className="rounded-lg border border-border bg-surface-card" icon={<Lock className="h-8 w-8" aria-hidden />}
          title="You can't open this profile" description="Profiles are open to the person, to HR, and to a Sales Manager for their own team." action={wayBack} />
      </div>
    );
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
      {workOnly && (
        // A Sales Manager reaches a team profile from Team Performance, Leads or search; there is no
        // HR list to return to, so give a plain way back.
        <Button variant="ghost" size="sm" className="-ml-2 h-11 text-secondary sm:h-9" onClick={goBack}>
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back
        </Button>
      )}
      <ProfileHeader emp={emp} hrView={hrView} isSelf={isSelf} canManageLogins={hasPermission(identity.employeeRole, "users_manage")}
        showCode={access.personal} backToEmployees={!isSelf && canAccessRoute("/hr", identity.employeeRole)}
        pendingDocs={progress.toRequest} onEdit={() => setEditing(true)} refresh={refresh}
        onRequestAll={() => { const open = docs.filter(d => d.status === "pending"); open.forEach(d => requestDoc(emp.id, d.id, identity.employeeName)); refresh(); setNotice(`${open.length} document${open.length === 1 ? "" : "s"} requested from ${emp.name.split(" ")[0]}.`); }} />

      <p role="status" className={notice ? "flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-success-700 dark:border-green-900 dark:bg-green-950 dark:text-green-300" : "sr-only"}>
        {notice && <><Check className="h-4 w-4 shrink-0" aria-hidden /><span className="flex-1">{notice}</span>
          <Button variant="ghost" size="sm" className="h-8 px-2" onClick={() => setNotice(null)}>Dismiss</Button></>}
      </p>

      {/* HR view: the name is the h1, so section headings are h2 (own view: h1 page, h2 name, h3 sections). */}
      <PanelLevelContext.Provider value={isSelf ? 3 : 2}>
      {tabs.length === 1 ? (
        // One section only (a Sales Manager's team view): no lonely tab strip, just the summary.
        <OverviewTab emp={emp} hrView={hrView} access={access} viewerName={identity.employeeName} onEdit={hrView ? () => setEditing(true) : undefined} />
      ) : (
      <Tabs value={tab} onValueChange={v => setTab(v as ProfileTab)} className="space-y-4">
        {/* Below 768 px six tabs do not fit: a labelled Select, as HR and Settings do. */}
        <div className="space-y-2 md:hidden">
          {/* The closed Select hides the counts, so on phones name what needs attention (PF3-F11). */}
          {tabs.some(t => t.key !== tab && count(t.key) > 0) && (
            <div className="flex flex-wrap gap-2">
              {tabs.filter(t => t.key !== tab && count(t.key) > 0).map(t => (
                <Button key={t.key} variant="outline" size="sm" className="h-9 border-amber-200 bg-warning-50 text-warning-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300"
                  onClick={() => setTab(t.key)}>
                  {t.key === "probation" ? "Probation decision due" : `${t.label}: ${count(t.key)} ${hrView ? "to review" : "requested"}`}
                </Button>
              ))}
            </div>
          )}
          <label htmlFor="profile-section" className="sr-only">Profile section</label>
          <Select value={tab} onValueChange={v => setTab(v as ProfileTab)}>
            <SelectTrigger id="profile-section" className="h-11 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {tabs.map(t => (
                <SelectItem key={t.key} value={t.key}>
                  {t.label}{count(t.key) > 0 ? (t.key === "probation" ? " · due" : ` · ${count(t.key)} ${t.key === "documents" ? (hrView ? "to review" : "requested") : ""}`.trimEnd()) : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="-mx-1 hidden overflow-x-auto px-1 md:block">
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
        <TabsContent value="overview" className="mt-0"><OverviewTab emp={emp} hrView={hrView} access={access} viewerName={identity.employeeName} onEdit={hrView ? () => setEditing(true) : undefined} /></TabsContent>
        {access.idAndDocuments && <TabsContent value="documents" className="mt-0"><DocumentsSection emp={emp} docs={docs} hrView={hrView} viewerId={identity.employeeId} viewerName={identity.employeeName} refresh={refresh} onNotice={setNotice} /></TabsContent>}
        {access.records && <TabsContent value="attendance" className="mt-0"><AttendanceTab emp={emp} isSelf={isSelf} hrView={hrView} /></TabsContent>}
        {access.records && <TabsContent value="requests" className="mt-0"><RequestsTab emp={emp} isSelf={isSelf} hrView={hrView} /></TabsContent>}
        {hrView && <TabsContent value="probation" className="mt-0"><ProbationPanel emp={emp} refresh={refresh} /></TabsContent>}
        {hrView && <TabsContent value="activity" className="mt-0"><ActivityTab emp={emp} docs={docs} /></TabsContent>}
      </Tabs>
      )}
      </PanelLevelContext.Provider>

      {hrView && <EditProfileDialog emp={emp} open={editing} onOpenChange={setEditing} onSaved={() => { refresh(); setNotice("Profile changes saved."); }} />}
    </div>
  );
}
