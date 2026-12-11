"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, BookOpen, Calendar, CalendarClock, CheckCircle, CheckCircle2, Eye, UserCheck, UserPlus, XCircle } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { logAuditEvent } from "@/lib/audit-log";
import { availableActions, nextRoundNumber, nextSteps, type ApplicationActionKey, type DetailTabKey, type NextStep } from "@/lib/recruitment";
import { cn } from "@/lib/utils";
import {
  approveForInterview, deleteApplication, reactivateApplication, updateApplicationStatus, type JobApplication,
} from "@/lib/job-applications-store";
import { DetailHeader, type CandidateNav, type HeaderAction } from "./detail-header";
import { Notice } from "./ui";
import { CandidateNoticeBanner, type CandidateNotice } from "./candidate-notice";
import { ProfileTab } from "./tabs/profile-tab";
import { InterviewsTab } from "./tabs/interviews-tab";
import { ExamsTab } from "./tabs/exams-tab";
import { CommsTab } from "./tabs/comms-tab";
import { NotesTab } from "./tabs/notes-tab";
import { ScheduleInterviewDialog } from "./dialogs/schedule-interview-dialog";
import { ScheduleExamDialog } from "./dialogs/schedule-exam-dialog";
import { DecisionDialog } from "./dialogs/decision-dialog";
import { OnboardEmployeeDialog } from "./dialogs/onboard-employee-dialog";

type DetailTab = DetailTabKey;
const TAB_LABEL: Record<DetailTab, string> = { profile: "Profile", interviews: "Interviews", exams: "Exams", comms: "Comms", notes: "Notes" };

export function ApplicationDetail({ app, onBack, nav }: { app: JobApplication; onBack: () => void; nav?: CandidateNav }) {
  const identity = useIdentity();
  const [tab, setTab] = useState<DetailTab>("profile");
  const [dialog, setDialog] = useState<"interview" | "exam" | "accept" | "reject" | "onboard" | "delete" | "discard" | null>(null);
  const [notes, setNotes] = useState(app.managerNotes);
  const [notice, setNotice] = useState<CandidateNotice | null>(null);
  // Where to go once unsaved notes are discarded (back to the list, or another candidate).
  const [leaveTo, setLeaveTo] = useState<(() => void) | null>(null);
  const notesDirty = notes !== app.managerNotes;

  // Another application opened in place: start on its profile with its own notes.
  useEffect(() => { setTab("profile"); setNotes(app.managerNotes); setNotice(null); }, [app.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Closing or reloading the tab with unsaved notes asks first (the browser's own prompt).
  useEffect(() => {
    if (!notesDirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [notesDirty]);

  const audit = (action: string, description: string, details: string) =>
    logAuditEvent({ category: "recruitment", action, actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description, details });

  const handlers: Record<ApplicationActionKey, Omit<HeaderAction, "key">> = {
    review: { label: "Mark under review", icon: Eye, onSelect: () => {
      updateApplicationStatus(app.id, "Under Review");
      audit("application_status_changed", "Application moved to Under Review", `${app.fullName} · ${app.jobTitle}`);
    } },
    approve: { label: "Approve for interview", icon: UserCheck, primary: true, variant: "default", onSelect: () => approveForInterview(app.id, identity.employeeName) },
    interview: { label: app.interviews.length ? `Schedule round ${nextRoundNumber(app)}` : "Schedule interview", icon: Calendar, primary: true, variant: "default", onSelect: () => setDialog("interview") },
    exam: { label: "Schedule exam", icon: BookOpen, primary: true, onSelect: () => setDialog("exam") },
    accept: { label: "Accept", icon: CheckCircle2, primary: true, onSelect: () => setDialog("accept") },
    reject: { label: "Reject", icon: XCircle, primary: true, variant: "danger", onSelect: () => setDialog("reject") },
    reactivate: { label: "Reactivate", icon: CheckCircle, primary: true, onSelect: () => {
      reactivateApplication(app.id, identity.employeeName);
      audit("application_reactivated", "Application reactivated — moved back to Under Review", app.jobTitle);
    } },
  };
  const keys = availableActions(app);
  // Only one filled button: approve if it gates the interview, else the interview itself.
  // Buttons: the stage's main step, Accept and Reject; the rest live in "More actions".
  const actions: HeaderAction[] = keys.map(key => {
    const h = handlers[key];
    const filled = key === "approve" || (key === "interview" && !keys.includes("approve"));
    const primary = filled || key === "accept" || key === "reject" || key === "reactivate"
      || (key === "review" && keys.length === 1) || (key === "exam" && !keys.includes("accept"));
    return { key, ...h, primary, variant: h.variant === "danger" ? "danger" : filled ? "default" : "outline" };
  });
  const steps = nextSteps(app);

  const leave = (go: () => void) => {
    if (!notesDirty) { go(); return; }
    setLeaveTo(() => go);
    setDialog("discard");
  };
  const back = () => leave(onBack);
  const guardedNav: CandidateNav | undefined = nav && { ...nav, onGo: target => leave(() => nav.onGo(target)) };
  const close = () => setDialog(null);
  const commCount = (app.commLog ?? []).length;

  return (
    <div className="space-y-5">
      <DetailHeader app={app} onBack={back} actions={actions} onDelete={() => setDialog("delete")} nav={guardedNav} />

      {app.status === "Accepted" && !app.linkedEmployeeId && (
        <Notice tone="success" title="Ready to onboard"
          action={<Button onClick={() => setDialog("onboard")}><UserPlus aria-hidden className="h-4 w-4" /> Create employee profile</Button>}>
          Create an employee profile for {app.fullName} so they appear in HR, payroll and attendance.
        </Notice>
      )}
      {app.status === "Accepted" && app.linkedEmployeeId && (
        <Notice tone="success" title={`Onboarded · ${app.linkedEmployeeCode ?? app.linkedEmployeeId}`}>
          Contract and welcome link: see Comms.
        </Notice>
      )}

      {notice && <CandidateNoticeBanner app={app} notice={notice} onDone={() => setNotice(null)} />}
      {steps.length > 0 && <NextSteps steps={steps} current={tab} onOpen={setTab} />}

      <Tabs value={tab} onValueChange={v => setTab(v as DetailTab)} className="space-y-4">
        <div className="-mx-1 overflow-x-auto px-1">
          <TabsList aria-label="Application sections" className="min-w-max">
            <TabsTrigger value="profile">Profile</TabsTrigger>
            <TabsTrigger value="interviews">Interviews <Count n={app.interviews.length} /></TabsTrigger>
            <TabsTrigger value="exams">Exams <Count n={app.exams.length} /></TabsTrigger>
            <TabsTrigger value="comms">Comms <Count n={commCount} /></TabsTrigger>
            <TabsTrigger value="notes">Notes{notesDirty && <span className="ml-1 text-warning-700 dark:text-amber-300" aria-label="unsaved">•</span>}</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="profile" className="mt-0"><ProfileTab app={app} /></TabsContent>
        <TabsContent value="interviews" className="mt-0">
          <InterviewsTab app={app} onSchedule={keys.includes("interview") ? () => setDialog("interview") : undefined} onNotify={setNotice} />
        </TabsContent>
        <TabsContent value="exams" className="mt-0">
          <ExamsTab app={app} onSchedule={keys.includes("exam") ? () => setDialog("exam") : undefined} />
        </TabsContent>
        <TabsContent value="comms" className="mt-0"><CommsTab app={app} /></TabsContent>
        <TabsContent value="notes" className="mt-0"><NotesTab app={app} notes={notes} onChange={setNotes} /></TabsContent>
      </Tabs>

      <ScheduleInterviewDialog app={app} open={dialog === "interview"} onOpenChange={o => !o && close()} />
      <ScheduleExamDialog app={app} open={dialog === "exam"} onOpenChange={o => !o && close()} />
      <DecisionDialog app={app} type={dialog === "reject" ? "reject" : "accept"} open={dialog === "accept" || dialog === "reject"}
        onOpenChange={o => !o && close()} onAccepted={() => setDialog(app.linkedEmployeeId ? null : "onboard")} />
      <OnboardEmployeeDialog app={app} open={dialog === "onboard"} onOpenChange={o => !o && close()} />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={o => !o && close()}
        title="Delete this application?"
        description={`${app.fullName}'s application, interviews, exams and notes will be permanently removed. This cannot be undone.`}
        confirmLabel="Delete application"
        onConfirm={() => { deleteApplication(app.id); onBack(); }}
      />
      <ConfirmDialog
        open={dialog === "discard"}
        onOpenChange={o => !o && close()}
        title="Leave without saving the notes?"
        description="Your changes to the internal notes will be lost."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        onConfirm={() => { (leaveTo ?? onBack)(); setLeaveTo(null); }}
      />
    </div>
  );
}

/** What needs attention, at the top of the detail rather than inside a tab. */
function NextSteps({ steps, current, onOpen }: { steps: NextStep[]; current: DetailTab; onOpen: (t: DetailTab) => void }) {
  return (
    <section aria-labelledby="next-steps" className="rounded-lg border border-border bg-surface-card px-4 py-3 shadow-sm">
      <h2 id="next-steps" className="text-sm font-semibold text-primary">Next steps</h2>
      <ul className="mt-2 space-y-1.5">
        {steps.slice(0, 4).map(s => (
          <li key={s.title} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {s.tone === "warning"
              ? <AlertTriangle aria-hidden className="h-4 w-4 shrink-0 text-warning-700 dark:text-amber-300" />
              : <CalendarClock aria-hidden className="h-4 w-4 shrink-0 text-muted" />}
            <span className={cn("min-w-0 flex-1", s.tone === "warning" ? "font-medium text-primary" : "text-secondary")}>
              {s.tone === "warning" && <span className="sr-only">Needs attention: </span>}{s.title}
            </span>
            {s.tab && s.tab !== current && (
              <Button variant="link" size="sm" className="h-auto px-0" onClick={() => onOpen(s.tab!)}>Open {TAB_LABEL[s.tab]}</Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Count({ n }: { n: number }) {
  return <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-xs tabular-nums text-secondary dark:bg-slate-700 dark:text-slate-200">{n}</span>;
}
