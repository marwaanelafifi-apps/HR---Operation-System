"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, Clock, FileText, Lock, PlayCircle, Repeat, ShieldCheck, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PublicCard, PUBLIC_INPUT, StatePanel } from "@/components/public/public-ui";
import { fmtDateGB, fmtTimeShort } from "@/lib/format";
import type { Exam } from "@/lib/job-applications-store";
import { examTimeLimit, examTimerPaused, fmtCountdown, minutesText, secondsLeft, timeLimitLabel } from "@/lib/exam-view";
import { HRContactLinks } from "@/components/public/support-contact";

const when = (iso?: string) => (iso ? `${fmtDateGB(iso)}, ${fmtTimeShort(iso)}` : "");

export function ExamVerify({ exam, value, error, onChange, onSubmit }: {
  exam: Exam | null; value: string; error: string; onChange: (v: string) => void; onSubmit: () => void;
}) {
  return (
    <PublicCard title="Confirm it's you" description="Enter the email or phone number you used in your job application.">
      {exam && (
        <div className="mb-5 rounded-md border border-muted bg-surface-inset px-3 py-2.5">
          <p className="text-sm font-semibold text-primary"><bdi>{exam.title}</bdi></p>
          {exam.scheduledAt && <p className="mt-0.5 text-[13px] text-muted">Scheduled for {when(exam.scheduledAt)}</p>}
        </div>
      )}
      <form onSubmit={e => { e.preventDefault(); onSubmit(); }} noValidate className="space-y-4">
        <FormField label="Email or phone number" htmlFor="verify-input" error={error}>
          <Input id="verify-input" inputMode="text" autoComplete="email" autoCapitalize="none" spellCheck={false}
            value={value} onChange={e => onChange(e.target.value)} placeholder="name@example.com or 01xxxxxxxxx"
            aria-invalid={!!error} aria-describedby={error ? "verify-input-error" : undefined} className={PUBLIC_INPUT} />
        </FormField>
        <Button type="submit" className="h-11 w-full">Continue</Button>
      </form>
    </PublicCard>
  );
}

function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 text-brand-700 dark:text-brand-300" aria-hidden="true">{icon}</span>
      <div>
        <dt className="text-[13px] text-muted">{label}</dt>
        <dd className="text-[15px] font-medium text-primary">{value}</dd>
      </div>
    </div>
  );
}

/** The formal pre-exam screen: summary, rules in three groups, the important notice, acknowledgement. */
export function ExamRules({ exam, candidate, lockOn, allowed, onStart }: {
  exam: Exam; candidate?: string; lockOn: boolean; allowed: number; onStart: () => void;
}) {
  const [ack, setAck] = useState(false);
  const limit = examTimeLimit(exam);
  const groups: [string, ReactNode[]][] = [
    ["Exam environment", [
      <>Stay on this page until you press <b>Submit exam</b>. The exam opens in full screen; keep it in full screen until you finish.</>,
      <>Turn on <b>Do Not Disturb</b> and close other apps before you start, so a call or message doesn&apos;t take you away.</>,
    ]],
    ["Monitored activity", [
      <>Switching tabs or apps, minimising the browser, locking your phone, leaving full screen or reloading the page counts as <b>leaving the exam</b> and is reported to the hiring team.</>,
      <>Copy, paste and right-click are turned off during the exam.</>,
    ]],
    ["Saving and submission", [
      <>Your answers save automatically as you type. Every question needs an answer before you can submit.</>,
      limit
        ? <><b>{timeLimitLabel(exam)}</b>, counted from the moment you press Start. A clock shows the time left and warns you at 5 minutes. When the time runs out, the answers you have written are sent automatically.</>
        : <><b>No time limit.</b> Take the time you need, but finish in one sitting.</>,
      <>You submit once. After that your answers can&apos;t be changed.</>,
    ]],
  ];
  let n = 0;
  return (
    <div className="mx-auto w-full max-w-[720px] space-y-4">
      <section className="rounded-lg border bg-surface-card p-5 shadow-sm sm:p-8">
        {candidate && <p className="text-sm text-secondary">For {candidate}</p>}
        <h1 className="mt-0.5 text-balance text-xl font-semibold tracking-tight text-primary sm:text-2xl"><bdi>{exam.title}</bdi></h1>
        <p className="mt-1.5 text-[15px] text-secondary">Read this page before you begin. The exam starts only when you press Start.</p>
        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-muted pt-5 sm:grid-cols-4">
          <Fact icon={<FileText className="h-4 w-4" />} label="Questions" value={String(exam.questions.length)} />
          <Fact icon={<Timer className="h-4 w-4" />} label="Time limit" value={limit ? minutesText(limit) : "No time limit"} />
          <Fact icon={<Repeat className="h-4 w-4" />} label="Attempts" value="1" />
          <Fact icon={<ShieldCheck className="h-4 w-4" />} label="Proctoring" value={lockOn ? "On" : "Off"} />
        </dl>
        {exam.scheduledAt && (
          <p className="mt-4 flex items-center gap-1.5 text-[13px] text-muted"><Clock className="h-3.5 w-3.5" aria-hidden="true" /> Scheduled for {when(exam.scheduledAt)}</p>
        )}
        {exam.instructions && (
          <div className="mt-5 rounded-md border border-muted bg-surface-inset p-3">
            <p className="text-sm font-semibold text-primary">Instructions from the hiring team</p>
            <p dir="auto" className="mt-1 whitespace-pre-wrap text-[15px] leading-6 text-secondary text-start">{exam.instructions}</p>
          </div>
        )}
      </section>

      <section className="rounded-lg border bg-surface-card p-5 shadow-sm sm:p-8" aria-labelledby="rules-title">
        <h2 id="rules-title" className="text-lg font-semibold text-primary">Exam rules</h2>
        <div className="mt-4 space-y-5">
          {groups.map(([label, items]) => (
            <div key={label}>
              <h3 className="text-sm font-semibold text-primary">{label}</h3>
              <ol className="mt-2 space-y-2.5">
                {items.map(item => {
                  n += 1;
                  return (
                    <li key={n} className="flex gap-3 text-[15px] leading-6 text-secondary">
                      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-semibold text-brand-800 dark:bg-brand-900 dark:text-brand-100" aria-hidden="true">{n}</span>
                      <span className="min-w-0">{item}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>
      </section>

      <aside role="note" aria-labelledby="exam-important" className="flex gap-3 rounded-lg border border-amber-300 bg-warning-50 p-4 text-warning-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100 sm:p-5">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="text-[15px] leading-6">
          <p id="exam-important" className="font-semibold">Important</p>
          <p className="mt-1">
            {lockOn && allowed === 0
              ? "If you leave the exam even once, it closes immediately and your answers are sent as they are. This can't be undone."
              : lockOn
                ? <>You get <b>{allowed} warning{allowed === 1 ? "" : "s"}</b>. If you leave the exam after that, it closes immediately and your answers are sent as they are. This can&apos;t be undone.</>
                : "Leaving the exam is recorded and shared with the hiring team. It can't be undone."}
          </p>
        </div>
      </aside>

      <section className="rounded-lg border bg-surface-card p-5 shadow-sm sm:p-8">
        <div className="flex items-start gap-3">
          <Checkbox id="exam-ack" checked={ack} onCheckedChange={v => setAck(v === true)} className="mt-1" />
          <label htmlFor="exam-ack" className="text-[15px] leading-6 text-primary">
            I have read the exam rules, and I understand that my activity during the exam is monitored.
          </label>
        </div>
        <Button onClick={onStart} disabled={!ack} className="mt-5 h-11 w-full" aria-describedby="start-hint">
          <PlayCircle className="h-4 w-4" aria-hidden="true" /> Start exam
        </Button>
        <p id="start-hint" className="mt-2 text-center text-[13px] text-muted">{ack ? "The exam opens in full screen." : "Tick the box above to start."}</p>
      </section>
    </div>
  );
}

/** Invalid link, already submitted, just submitted, locked. */
export function ExamEndState({ stage, allowed, exam }: { stage: "invalid" | "already" | "submitted" | "locked" | "timeup"; allowed: number; exam: Exam | null }) {
  const help = <p className="text-[14px] text-muted">Questions about your exam? Contact the hiring team<HRContactLinks prefix=": " />.</p>;
  if (stage === "invalid") {
    return (
      <StatePanel tone="warning" title="This exam link doesn't work">
        <p>It may be incomplete, or the hiring team may have replaced it with a new link.</p>{help}
      </StatePanel>
    );
  }
  if (stage === "locked") {
    const pausedLeft = exam && examTimerPaused(exam) ? secondsLeft(exam) : null;
    return (
      <StatePanel tone="neutral" icon={<Lock className="h-5 w-5" />} title="Your exam was closed and sent">
        <p>
          The exam page was left more than the allowed {allowed} time{allowed === 1 ? "" : "s"}
          {exam?.lockedAt ? ` (closed ${fmtDateGB(exam.lockedAt)}, ${fmtTimeShort(exam.lockedAt)})` : ""}, so the exam closed and the answers you had written were sent to the hiring team.
        </p>
        <p>If a call, a notification or a technical problem caused this, tell the hiring team. They can review it and reopen the exam.</p>
        {pausedLeft !== null && (
          <p className="flex items-start gap-2 font-medium" data-testid="exam-timer-paused">
            <Timer className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Timer paused while locked. If the exam is reopened, you continue with the <span className="tabular-nums">{fmtCountdown(pausedLeft)}</span> you had left.</span>
          </p>
        )}
        {help}
      </StatePanel>
    );
  }
  if (stage === "timeup") {
    const limit = exam ? examTimeLimit(exam) : null;
    return (
      <StatePanel tone="neutral" icon={<Timer className="h-5 w-5" />} title="Time's up: your exam was sent">
        <p>
          {limit ? `The ${minutesText(limit)} time limit ended` : "The time limit ended"}
          {exam?.timedOutAt ? ` at ${fmtTimeShort(exam.timedOutAt)}` : ""}, so the answers you had written were sent to the hiring team. They will contact you on WhatsApp or by phone about the next step.
        </p>
        {help}
      </StatePanel>
    );
  }
  const title = stage === "submitted" ? "Exam submitted. Thank you!" : "You've already submitted this exam";
  return (
    <StatePanel tone="success" title={title}>
      <p>{stage === "submitted" ? "Your answers are with the hiring team. They will contact you on WhatsApp or by phone about the next step." : `Your answers${exam?.candidateSubmittedAt ? ` were sent on ${fmtDateGB(exam.candidateSubmittedAt)}` : " were already sent"}${exam?.timedOutAt ? ", when the time limit ran out" : ""}. Each exam can be taken once.`}</p>
      {help}
    </StatePanel>
  );
}
