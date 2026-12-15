"use client";

import { useState } from "react";
import { AlertTriangle, BookOpen, Check, Clock, Copy, LockOpen, Settings2, ShieldCheck } from "lucide-react";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusPill } from "@/components/ui/status-pill";
import { WAIcon } from "@/components/ui/wa-icon";
import { fmtWeekdayDateYear, timeLabel } from "@/lib/format";
import { examState, type ExamState } from "@/lib/recruitment";
import { cn } from "@/lib/utils";
import { examTimerPaused, fmtCountdown, secondsLeft, timeLimitLabel } from "@/lib/exam-view";
import { EXAM_VIOLATION_LABELS, examAllowedExits, examLockEnabled, unlockExam, type Exam, type JobApplication } from "@/lib/job-applications-store";
import { WA_BUTTON, examInviteUrl, fmtStamp, openWhatsApp, useCopy } from "../shared";
import { ExamSettingsDialog, RecordScoreDialog } from "../dialogs/exam-dialogs";

const STATE_PILL: Record<ExamState, { label: string; tone: "success" | "danger" | "info" | "brand" | "warning" }> = {
  scored: { label: "Scored", tone: "success" },
  locked: { label: "Locked", tone: "danger" },
  submitted: { label: "Submitted", tone: "info" },
  in_progress: { label: "In progress", tone: "brand" },
  pending: { label: "Not started", tone: "warning" },
};

function proctoringLabel(ex: Exam): string {
  if (!examLockEnabled(ex)) return "Anti-cheating lock off · exits are logged only";
  const n = examAllowedExits(ex);
  return `Anti-cheating lock on · ${n === 0 ? "locks on first exit" : `${n} warning${n === 1 ? "" : "s"} before lock`}`;
}

/** Exams: schedule, state, link, proctoring and violations, answers and score. */
export function ExamsTab({ app, onSchedule }: { app: JobApplication; onSchedule?: () => void }) {
  const [copied, copy] = useCopy();
  const [scoring, setScoring] = useState<Exam | null>(null);
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const settingsExam = app.exams.find(e => e.id === settingsFor) ?? null;

  if (app.exams.length === 0) {
    return (
      <EmptyState
        className="rounded-lg border border-border bg-surface-card"
        icon={<BookOpen className="h-8 w-8" aria-hidden />}
        title="No exams yet"
        description={onSchedule ? "Set a written exam; the candidate gets a private link." : "An exam can be set once the application is approved."}
        action={onSchedule && <Button onClick={onSchedule}><BookOpen aria-hidden className="h-4 w-4" /> Schedule exam</Button>}
      />
    );
  }

  return (
    <div className="space-y-3">
      {app.exams.map(ex => {
        const state = examState(ex);
        const violations = ex.violations ?? [];
        const link = `${typeof window === "undefined" ? "" : window.location.origin}/exam/${ex.token}`;
        return (
          <article key={ex.id} className="rounded-lg border border-border bg-surface-card p-4 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-primary"><bdi>{ex.title}</bdi></h3>
                  <StatusPill status={STATE_PILL[state].label} tone={STATE_PILL[state].tone} />
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-secondary">
                  <Clock aria-hidden className="h-4 w-4 text-muted" />
                  {fmtWeekdayDateYear(ex.scheduledAt.slice(0, 10))} at {timeLabel(ex.scheduledAt.slice(11, 16))} · {timeLimitLabel(ex)}
                </p>
                {ex.instructions && <p className="mt-2 text-sm text-secondary">{ex.instructions}</p>}
              </div>
              {state === "submitted" && <Button size="sm" className="shrink-0 self-start" onClick={() => setScoring(ex)}>Record score</Button>}
            </div>

            {ex.token && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => copy(ex.id, link)} aria-label={`Copy exam link for ${ex.title}`}>
                  {copied === ex.id ? <><Check aria-hidden className="h-4 w-4" /> Copied</> : <><Copy aria-hidden className="h-4 w-4" /> Copy exam link</>}
                </Button>
                {app.phone && !ex.candidateSubmittedAt && (
                  <Button size="sm" className={WA_BUTTON} onClick={() => openWhatsApp(examInviteUrl(app, ex))}>
                    <WAIcon className="h-4 w-4" /> Send on WhatsApp
                  </Button>
                )}
                <span aria-live="polite" className="sr-only">{copied === ex.id ? "Exam link copied" : ""}</span>
              </div>
            )}
            {ex.token && !ex.candidateSubmittedAt && <PrototypeLinkNote className="mt-2" />}

            {(ex.candidateVerifiedAt || ex.candidateStartedAt || ex.candidateSubmittedAt) && (
              <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs">
                {ex.candidateVerifiedAt && <div className="flex gap-1"><dt className="text-muted">Verified</dt><dd className="text-secondary">{fmtStamp(ex.candidateVerifiedAt)}</dd></div>}
                {ex.candidateStartedAt && <div className="flex gap-1"><dt className="text-muted">Started</dt><dd className="text-secondary">{fmtStamp(ex.candidateStartedAt)}</dd></div>}
                {ex.candidateSubmittedAt && <div className="flex gap-1"><dt className="text-muted">Submitted</dt><dd className="font-medium text-success-700 dark:text-emerald-300">{fmtStamp(ex.candidateSubmittedAt)}{ex.timedOutAt ? " (time ran out, answers so far sent)" : ""}</dd></div>}
              </dl>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-secondary">
              <ShieldCheck aria-hidden className="h-4 w-4 text-brand-700 dark:text-brand-400" />
              <span>{proctoringLabel(ex)}</span>
              {(state === "pending" || state === "in_progress") && (
                <Button variant="ghost" size="sm" onClick={() => setSettingsFor(ex.id)}><Settings2 aria-hidden className="h-4 w-4" /> Edit settings</Button>
              )}
            </div>

            {violations.length > 0 && (
              <div className={cn("mt-3 rounded-md border p-3", ex.lockedAt
                ? "border-rose-200 dark:border-rose-900 bg-danger-50 dark:bg-rose-950"
                : "border-amber-200 dark:border-amber-900 bg-warning-50 dark:bg-amber-950")}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className={cn("flex items-center gap-1.5 text-sm font-semibold", ex.lockedAt ? "text-danger-700 dark:text-rose-300" : "text-warning-700 dark:text-amber-300")}>
                    <AlertTriangle aria-hidden className="h-4 w-4" />
                    {ex.lockedAt
                      ? `Locked ${fmtStamp(ex.lockedAt)}, answers auto-submitted`
                      : `Candidate left the exam ${violations.length} time${violations.length === 1 ? "" : "s"}`}
                  </p>
                  {ex.lockedAt && !ex.completedAt && (
                    <Button variant="outline" size="sm" onClick={() => unlockExam(app.id, ex.id)} title="Let the candidate reopen the link and continue. Their saved answers are kept.">
                      <LockOpen aria-hidden className="h-4 w-4" /> Unlock exam
                    </Button>
                  )}
                </div>
                <ol className="mt-2 space-y-1">
                  {violations.map((v, i) => (
                    <li key={i} className="flex gap-3 text-xs text-secondary">
                      <span className="w-36 shrink-0 tabular-nums text-muted">{new Date(v.at).toLocaleString("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" })}</span>
                      <span>{EXAM_VIOLATION_LABELS[v.type]}</span>
                    </li>
                  ))}
                </ol>
                {examTimerPaused(ex) && (
                  <p className="mt-2 text-xs text-secondary">Timer paused while locked: after an unlock the candidate continues with the <span className="tabular-nums">{fmtCountdown(secondsLeft(ex) ?? 0)}</span> they had left.</p>
                )}
                {ex.unlockedAt && <p className="mt-2 text-xs text-secondary">Unlocked by the hiring team on {fmtStamp(ex.unlockedAt)}.</p>}
              </div>
            )}

            {ex.candidateSubmittedAt && ex.questions.length > 0 && (
              <div className="mt-4">
                <h4 className="text-sm font-semibold text-primary">Candidate answers</h4>
                <ol className="mt-2 divide-y divide-border rounded-md border border-border">
                  {ex.questions.map((q, qi) => (
                    <li key={qi} className="p-3">
                      <p className="text-sm font-medium text-primary"><span className="tabular-nums text-muted">{qi + 1}.</span> {q.question}</p>
                      <p dir="auto" className="mt-1 whitespace-pre-wrap text-sm text-secondary text-start">{q.answer || <span className="italic text-muted">No answer provided</span>}</p>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {ex.completedAt && ex.score && (
              <div className="mt-3 rounded-md bg-success-50 p-3 dark:bg-emerald-950">
                <p className="text-sm font-semibold text-success-700 dark:text-emerald-300">Score: {ex.score}</p>
                {ex.notes && <p className="mt-1 text-sm text-primary"><bdi>{ex.notes}</bdi></p>}
              </div>
            )}
          </article>
        );
      })}

      {onSchedule && <Button variant="outline" onClick={onSchedule}><BookOpen aria-hidden className="h-4 w-4" /> Schedule another exam</Button>}

      <RecordScoreDialog app={app} exam={scoring} onOpenChange={o => !o && setScoring(null)} />
      <ExamSettingsDialog app={app} exam={settingsExam} onOpenChange={o => !o && setSettingsFor(null)} />
    </div>
  );
}
