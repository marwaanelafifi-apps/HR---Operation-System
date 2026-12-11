"use client";

import { useState } from "react";
import { Calendar, CalendarClock, CalendarX, MoreHorizontal, Star, UserX } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { WAIcon } from "@/components/ui/wa-icon";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusPill } from "@/components/ui/status-pill";
import { logAuditEvent } from "@/lib/audit-log";
import { fmtWeekdayDateYear, timeLabel } from "@/lib/format";
import { loadOffice } from "@/lib/office-location";
import { interviewState, isInterviewOverdue, type InterviewState } from "@/lib/recruitment";
import { cancelText, rescheduleLogLabel, rescheduleText, waSendUrl } from "@/lib/recruitment-messages";
import { cn } from "@/lib/utils";
import { cancelInterview, logCandidateComm, recordNotAttended, type Interview, type JobApplication } from "@/lib/job-applications-store";
import { WA_BUTTON, openWhatsApp } from "../shared";
import { Notice } from "../ui";
import { CompleteInterviewDialog, RescheduleDialog } from "../dialogs/interview-dialogs";

const STATE_PILL: Record<InterviewState, { label: string; tone: "success" | "danger" | "brand" | "neutral" | "orange" }> = {
  pending: { label: "Scheduled", tone: "brand" },
  passed: { label: "Passed", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  not_attended: { label: "Not attended", tone: "orange" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

const REC_TONE = { Hire: "success", Hold: "warning", "No Hire": "danger" } as const;

/** Rounds as a timeline: when, with whom, result, rating, recommendation, notes. */
export function InterviewsTab({ app, onSchedule }: { app: JobApplication; onSchedule?: () => void }) {
  const identity = useIdentity();
  const [completing, setCompleting] = useState<Interview | null>(null);
  const [rescheduling, setRescheduling] = useState<Interview | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "cancel" | "absent"; iv: Interview } | null>(null);
  // Candidate still to be told about a reschedule / cancellation (kept until sent or dismissed).
  const [notify, setNotify] = useState<{ kind: "reschedule"; round: number; date: string; time: string } | { kind: "cancel"; round: number } | null>(null);

  const audit = (action: string, description: string) =>
    logAuditEvent({ category: "recruitment", action, actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description, details: app.jobTitle });

  function sendNotice() {
    if (!notify) return;
    const office = loadOffice().name;
    if (notify.kind === "reschedule") {
      openWhatsApp(waSendUrl(app.phone, rescheduleText(app, notify.round, notify.date, notify.time, office)));
      logCandidateComm(app.id, { type: "interview_invite", label: rescheduleLogLabel(notify.round, notify.date, notify.time), sentAt: new Date().toISOString(), sentByName: identity.employeeName });
    } else {
      openWhatsApp(waSendUrl(app.phone, cancelText(app, notify.round)));
      logCandidateComm(app.id, { type: "other", label: `Round ${notify.round} interview cancellation notice sent`, sentAt: new Date().toISOString(), sentByName: identity.employeeName });
    }
    setNotify(null);
  }

  const rounds = [...app.interviews].sort((a, b) => a.round - b.round);

  return (
    <div className="space-y-4">
      {notify && (
        <Notice
          tone={notify.kind === "cancel" ? "warning" : "info"}
          title={notify.kind === "cancel" ? `Round ${notify.round} cancelled` : `Round ${notify.round} moved to ${fmtWeekdayDateYear(notify.date)} at ${timeLabel(notify.time)}`}
          action={<>
            <Button variant="ghost" size="sm" onClick={() => setNotify(null)}>Dismiss</Button>
            {app.phone && <Button size="sm" className={WA_BUTTON} onClick={sendNotice}><WAIcon className="h-4 w-4" /> Notify candidate</Button>}
          </>}
        >
          {app.fullName.split(" ")[0]} has not been told yet.
        </Notice>
      )}

      {rounds.length === 0 ? (
        <EmptyState
          className="rounded-lg border border-border bg-surface-card"
          icon={<Calendar className="h-8 w-8" aria-hidden />}
          title="No interviews yet"
          description={onSchedule ? "Book the first round; you can send the invite on WhatsApp right after." : "Interviews can be booked once the application is approved."}
          action={onSchedule && <Button onClick={onSchedule}><Calendar aria-hidden className="h-4 w-4" /> Schedule interview</Button>}
        />
      ) : (
        <ol className="space-y-3" aria-label="Interview rounds">
          {rounds.map(iv => {
            const state = interviewState(iv);
            const overdue = isInterviewOverdue(iv);
            return (
              <li key={iv.id} className={cn("rounded-lg border bg-surface-card p-4 shadow-sm", overdue ? "border-amber-300 dark:border-amber-800" : "border-border")}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-primary">Round {iv.round}</h3>
                      <StatusPill status={STATE_PILL[state].label} tone={STATE_PILL[state].tone} />
                      {overdue && <StatusPill status="Overdue" tone="warning" />}
                      {iv.rescheduledFrom && <StatusPill status="Rescheduled" tone="info" />}
                    </div>
                    <p className="mt-1 text-sm text-secondary">
                      {fmtWeekdayDateYear(iv.date)} at {timeLabel(iv.time)} · with {iv.interviewerName}
                    </p>
                    {iv.rescheduledFrom && (
                      <p className="mt-0.5 text-xs text-muted">Was {fmtWeekdayDateYear(iv.rescheduledFrom.date)} at {timeLabel(iv.rescheduledFrom.time)}</p>
                    )}
                  </div>
                  {state === "pending" && (
                    <div className="flex shrink-0 items-center gap-2">
                      <Button size="sm" onClick={() => setCompleting(iv)}>Complete</Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="sm" className="w-8 px-0" aria-label={`More actions for round ${iv.round}`}><MoreHorizontal aria-hidden className="h-4 w-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setRescheduling(iv)}><CalendarClock aria-hidden className="h-4 w-4" /> Reschedule</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setConfirm({ kind: "absent", iv })}><UserX aria-hidden className="h-4 w-4" /> Mark not attended</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setConfirm({ kind: "cancel", iv })} className="text-danger-700 focus:text-danger-700 dark:text-rose-300"><CalendarX aria-hidden className="h-4 w-4" /> Cancel interview</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  )}
                </div>

                {(iv.rating || iv.recommendation) && (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    {iv.rating ? (
                      <span className="inline-flex items-center gap-1 text-sm text-secondary" aria-label={`Rating ${iv.rating} of 5`}>
                        <span aria-hidden className="flex">{[1, 2, 3, 4, 5].map(s => <Star key={s} className={cn("h-4 w-4", s <= iv.rating! ? "fill-amber-400 text-amber-500" : "text-slate-300 dark:text-slate-600")} />)}</span>
                        <span className="tabular-nums">{iv.rating}/5</span>
                      </span>
                    ) : null}
                    {iv.recommendation && <StatusPill status={`Recommends: ${iv.recommendation === "No Hire" ? "No hire" : iv.recommendation}`} tone={REC_TONE[iv.recommendation]} />}
                  </div>
                )}
                {iv.feedback && (
                  <div className="mt-3 rounded-md bg-brand-25 p-3 dark:bg-slate-900">
                    <p className="text-xs font-medium text-muted">Interview notes</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-primary">{iv.feedback}</p>
                  </div>
                )}
                {iv.cancelled && iv.cancelledBy && <p className="mt-2 text-xs text-muted">Cancelled by {iv.cancelledBy}</p>}
              </li>
            );
          })}
        </ol>
      )}

      {rounds.length > 0 && onSchedule && (
        <Button variant="outline" onClick={onSchedule}><Calendar aria-hidden className="h-4 w-4" /> Schedule another round</Button>
      )}

      <CompleteInterviewDialog app={app} interview={completing} onOpenChange={o => !o && setCompleting(null)} />
      <RescheduleDialog app={app} interview={rescheduling} onOpenChange={o => !o && setRescheduling(null)}
        onDone={info => setNotify({ kind: "reschedule", ...info })} />
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={o => { if (!o) setConfirm(null); }}
        title={confirm?.kind === "cancel" ? `Cancel round ${confirm.iv.round}?` : `Mark round ${confirm?.iv.round ?? ""} as not attended?`}
        description={confirm?.kind === "cancel"
          ? "The application goes back to Under Review. You can book a new round afterwards and notify the candidate."
          : "The round is closed as not attended. You can book a new round afterwards."}
        confirmLabel={confirm?.kind === "cancel" ? "Cancel interview" : "Mark not attended"}
        cancelLabel={confirm?.kind === "cancel" ? "Keep interview" : "Back"}
        variant={confirm?.kind === "cancel" ? "danger" : "default"}
        onConfirm={() => {
          if (!confirm) return;
          const { iv } = confirm;
          if (confirm.kind === "cancel") {
            cancelInterview(app.id, iv.id, identity.employeeName);
            audit("interview_cancelled", `Interview Round ${iv.round} cancelled`);
            setNotify({ kind: "cancel", round: iv.round });
          } else {
            recordNotAttended(app.id, iv.id, identity.employeeName);
            audit("interview_not_attended", `Interview Round ${iv.round} — candidate did not attend`);
          }
        }}
      />
    </div>
  );
}
