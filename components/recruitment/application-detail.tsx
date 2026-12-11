"use client";

import { useEffect, useState } from "react";
import { BookOpen, Calendar, CheckCircle, CheckCircle2, Eye, UserCheck, UserPlus, XCircle } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { logAuditEvent } from "@/lib/audit-log";
import { availableActions, nextRoundNumber, type ApplicationActionKey } from "@/lib/recruitment";
import {
  approveForInterview, deleteApplication, reactivateApplication, updateApplicationStatus, type JobApplication,
} from "@/lib/job-applications-store";
import { DetailHeader, type HeaderAction } from "./detail-header";
import { Notice } from "./ui";
import { ProfileTab } from "./tabs/profile-tab";
import { InterviewsTab } from "./tabs/interviews-tab";
import { ExamsTab } from "./tabs/exams-tab";
import { CommsTab } from "./tabs/comms-tab";
import { NotesTab } from "./tabs/notes-tab";
import { ScheduleInterviewDialog } from "./dialogs/schedule-interview-dialog";
import { ScheduleExamDialog } from "./dialogs/schedule-exam-dialog";
import { DecisionDialog } from "./dialogs/decision-dialog";
import { OnboardEmployeeDialog } from "./dialogs/onboard-employee-dialog";

type DetailTab = "profile" | "interviews" | "exams" | "comms" | "notes";

export function ApplicationDetail({ app, onBack }: { app: JobApplication; onBack: () => void }) {
  const identity = useIdentity();
  const [tab, setTab] = useState<DetailTab>("profile");
  const [dialog, setDialog] = useState<"interview" | "exam" | "accept" | "reject" | "onboard" | "delete" | "discard" | null>(null);
  const [notes, setNotes] = useState(app.managerNotes);
  const notesDirty = notes !== app.managerNotes;

  // Another application opened in place: start on its profile with its own notes.
  useEffect(() => { setTab("profile"); setNotes(app.managerNotes); }, [app.id]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const actions: HeaderAction[] = keys.map(key => {
    const h = handlers[key];
    const filled = key === "approve" || (key === "interview" && !keys.includes("approve"));
    return { key, ...h, variant: h.variant === "danger" ? "danger" : filled ? "default" : "outline" };
  });

  const back = () => (notesDirty ? setDialog("discard") : onBack());
  const close = () => setDialog(null);
  const commCount = (app.commLog ?? []).length;

  return (
    <div className="space-y-5">
      <DetailHeader app={app} onBack={back} actions={actions} onDelete={() => setDialog("delete")} />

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
          <InterviewsTab app={app} onSchedule={keys.includes("interview") ? () => setDialog("interview") : undefined} />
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
        onConfirm={onBack}
      />
    </div>
  );
}

function Count({ n }: { n: number }) {
  return <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-xs tabular-nums text-secondary dark:bg-slate-700 dark:text-slate-200">{n}</span>;
}
