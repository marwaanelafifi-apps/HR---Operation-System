"use client";

import { useMemo, useState } from "react";
import { Calendar, Eye, Trash2, UserCheck, UserPlus, BookOpen, CheckCircle, CheckCircle2, XCircle } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { loadEmployees } from "@/lib/employees-store";
import { logAuditEvent } from "@/lib/audit-log";
import { updateApplicationStatus, approveForInterview, reactivateApplication, updateManagerNotes, deleteApplication } from "@/lib/job-applications-store";
import type { JobApplication } from "@/lib/job-applications-store";
import { CARD, FOCUS, BTN, BTN_VARIANTS } from "./shared";
import type { DetailAction } from "./shared";
import { OverflowMenu, ConfirmDialog } from "./ui";
import { DetailHeader } from "./detail-header";
import { ProfileTab } from "./tabs/profile-tab";
import { InterviewsTab } from "./tabs/interviews-tab";
import { ExamsTab } from "./tabs/exams-tab";
import { CommsTab } from "./tabs/comms-tab";
import { ScheduleInterviewModal } from "./dialogs/schedule-interview-dialog";
import { ScheduleExamModal } from "./dialogs/schedule-exam-dialog";
import { DecisionModal } from "./dialogs/decision-dialog";
import { OnboardEmployeeModal } from "./dialogs/onboard-employee-dialog";

// ── Application detail ───────────────────────────────────────────────────────

export function ApplicationDetail({ app, onBack, employeeName }: {
  app: JobApplication;
  onBack: () => void;
  employeeId: string;
  employeeName: string;
  employeeRole: string;
}) {
  const identity = useIdentity();
  const [activeTab, setActiveTab] = useState<"info" | "interviews" | "exams" | "notes" | "comms">("info");
  const [showSchedule, setShowSchedule] = useState(false);
  const [showExam, setShowExam] = useState(false);
  const [showDecision, setShowDecision] = useState<"accept" | "reject" | null>(null);
  const [showOnboard, setShowOnboard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notes, setNotes] = useState(app.managerNotes);
  const [notesSaved, setNotesSaved] = useState(false);
  const employees = useMemo(() => loadEmployees(), []);

  function saveNotes() {
    updateManagerNotes(app.id, notes);
    setNotesSaved(true);
    setTimeout(() => setNotesSaved(false), 2000);
  }

  const canScheduleInterview = !app.approvalRequired || app.approvedBy;

  const actions: DetailAction[] = [];
  if (app.status === "New") actions.push({ key: "review", label: "Mark Under Review", icon: Eye, variant: "secondary", onClick: () => {
    updateApplicationStatus(app.id, "Under Review");
    logAuditEvent({ category: "recruitment", action: "application_status_changed", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Application moved to Under Review`, details: `${app.fullName} · ${app.jobTitle}` });
  }});
  if (app.approvalRequired && !app.approvedBy) actions.push({ key: "approve", label: "Approve for Interview", icon: UserCheck, variant: "primary", onClick: () => approveForInterview(app.id, employeeName) });
  if (canScheduleInterview && app.interviews.length === 0 && app.status !== "Rejected") actions.push({ key: "interview", label: "Schedule Interview", icon: Calendar, variant: "primary", onClick: () => setShowSchedule(true) });
  if (app.status !== "New" && app.status !== "Rejected") actions.push({ key: "exam", label: "Schedule Exam", icon: BookOpen, variant: "secondary", onClick: () => setShowExam(true) });
  if (app.status !== "Accepted" && app.status !== "Rejected" && app.status !== "New") {
    actions.push({ key: "accept", label: "Accept", icon: CheckCircle2, variant: "success", onClick: () => setShowDecision("accept") });
    actions.push({ key: "reject", label: "Reject", icon: XCircle, variant: "danger", onClick: () => setShowDecision("reject") });
  }
  if (app.status === "Rejected") {
    actions.push({ key: "reactivate", label: "Reactivate", icon: CheckCircle, variant: "secondary", onClick: () => {
      reactivateApplication(app.id, employeeName);
      logAuditEvent({ category: "recruitment", action: "application_reactivated", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: "Application reactivated — moved back to Under Review", details: app.jobTitle });
    }});
  }
  const deleteItem = { key: "delete", label: "Delete application", icon: Trash2, danger: true, onClick: () => setConfirmDelete(true) };

  const tabs = [
    { key: "info" as const, label: "Profile" },
    { key: "interviews" as const, label: "Interviews", count: app.interviews.length },
    { key: "exams" as const, label: "Exams", count: app.exams.length },
    { key: "notes" as const, label: "Notes" },
    { key: "comms" as const, label: "Comms", count: (app.commLog ?? []).length || undefined },
  ];

  return (
    <div className="space-y-5 pb-24 sm:pb-0">
      <DetailHeader app={app} onBack={onBack} actions={actions} deleteItem={deleteItem} />

      {/* Tabs */}
      <div role="tablist" aria-label="Application sections" className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {tabs.map(t => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.key)}
              className={`-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition ${FOCUS} ${active
                ? "border-brand-700 text-brand-700 dark:border-brand-300 dark:text-brand-300"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"}`}
            >
              {t.label}
              {t.count !== undefined && (
                <span className={`min-w-[20px] rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold leading-none ${active
                  ? "bg-brand-700 text-white dark:bg-brand-300 dark:text-brand-950"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Onboarding banner — shown on Accepted candidates until an employee profile is created. */}
      {app.status === "Accepted" && !app.linkedEmployeeId && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/40 dark:bg-emerald-950/30">
          <div className="flex items-start gap-3">
            <UserPlus className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300" />
            <div>
              <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">Ready to onboard</p>
              <p className="mt-0.5 text-[13px] text-emerald-900/80 dark:text-emerald-200/80">Create an employee profile for {app.fullName} so they appear in HR, payroll and attendance.</p>
            </div>
          </div>
          <button onClick={() => setShowOnboard(true)} className="flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700/90">
            <UserPlus className="h-3.5 w-3.5" /> Create Employee Profile
          </button>
        </div>
      )}
      {app.status === "Accepted" && app.linkedEmployeeId && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm dark:border-emerald-900/40 dark:bg-emerald-950/30">
          <CheckCircle className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
          <span className="font-semibold text-emerald-900 dark:text-emerald-100">Onboarded</span>
          <span className="text-emerald-900/80 dark:text-emerald-200/80">· {app.linkedEmployeeCode ?? app.linkedEmployeeId}</span>
        </div>
      )}

      {activeTab === "info" && <ProfileTab app={app} />}
      {activeTab === "interviews" && <InterviewsTab app={app} employeeName={employeeName} />}
      {activeTab === "exams" && <ExamsTab app={app} />}
      {activeTab === "comms" && <CommsTab app={app} />}
      {activeTab === "notes" && (
        <div className={`${CARD} p-5 sm:p-6`}>
          <label htmlFor="manager-notes" className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-100">Internal notes</label>
          <textarea
            id="manager-notes"
            className="w-full min-h-[160px] resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-transparent dark:text-slate-100"
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="Internal notes about this applicant..."
          />
          <div className="mt-3 flex items-center gap-2">
            <button onClick={saveNotes} className={`${BTN} ${BTN_VARIANTS.primary}`}>Save Notes</button>
            {notesSaved && <span className="text-sm font-medium text-emerald-600">✓ Saved</span>}
          </div>
        </div>
      )}

      {/* Mobile action bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 border-t border-slate-200 bg-white/95 p-3 pr-[88px] backdrop-blur sm:hidden dark:border-slate-800 dark:bg-brand-950/95">
        {actions[0] ? (
          <button onClick={actions[0].onClick} className={`${BTN} ${BTN_VARIANTS[actions[0].variant]} flex-1`}>
            {(() => { const Icon = actions[0].icon; return <Icon className="h-4 w-4" />; })()}
            {actions[0].label}
          </button>
        ) : <span className="flex-1" />}
        <OverflowMenu placement="up" items={[...actions.slice(1).map(a => ({ key: a.key, label: a.label, icon: a.icon, onClick: a.onClick })), deleteItem]} />
      </div>

      {showSchedule && (
        <ScheduleInterviewModal app={app} employees={employees} onClose={() => setShowSchedule(false)} />
      )}
      {showExam && (
        <ScheduleExamModal app={app} onClose={() => setShowExam(false)} />
      )}
      {showDecision && (
        <DecisionModal
          type={showDecision}
          appId={app.id}
          applicantName={app.fullName}
          appPhone={app.phone}
          appStartDate={app.startDate}
          onClose={() => setShowDecision(null)}
          onAccepted={() => { if (!app.linkedEmployeeId) setShowOnboard(true); }}
        />
      )}
      {showOnboard && (
        <OnboardEmployeeModal app={app} onClose={() => setShowOnboard(false)} />
      )}
      {confirmDelete && (
        <ConfirmDialog
          title="Delete this application?"
          message={`${app.fullName}'s application, interviews, exams and notes will be permanently removed. This cannot be undone.`}
          confirmLabel="Delete"
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => { deleteApplication(app.id); onBack(); }}
        />
      )}
    </div>
  );
}
