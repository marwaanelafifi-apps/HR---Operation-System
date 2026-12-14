"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CheckCheck, Loader2, Maximize, Send, ShieldCheck, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { fmtTimeShort } from "@/lib/format";
import { TIME_WARNING_SECONDS, answeredCount, countdownSpoken, fmtCountdown, listQuestions, unansweredNumbers } from "@/lib/exam-view";
import type { Exam } from "@/lib/job-applications-store";

export type SaveState = { state: "idle" | "saving" | "saved"; at?: string };

/** The running exam: one question at a time, a numbered navigator, progress, save state, confirmed submit. */
export function ExamQuestions({
  exam, candidate, answers, onAnswer, save, lockOn, remaining, secondsLeft = null, canFullscreen, isFullscreen, onFullscreen, onSubmit, submitting,
}: {
  exam: Exam;
  candidate?: string;
  answers: string[];
  onAnswer: (index: number, value: string) => void;
  save: SaveState;
  lockOn: boolean;
  remaining: number;
  /** Seconds before the answers are sent automatically; null when the exam has no time limit. */
  secondsLeft?: number | null;
  canFullscreen: boolean;
  isFullscreen: boolean;
  onFullscreen: () => void;
  onSubmit: () => void;
  submitting: boolean;
}) {
  const total = exam.questions.length;
  const [current, setCurrent] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const done = answeredCount(answers);
  const missing = unansweredNumbers(answers, total);
  const lastWarning = lockOn && remaining === 0;
  const timeLow = secondsLeft !== null && secondsLeft <= TIME_WARNING_SECONDS;

  useEffect(() => { areaRef.current?.focus(); }, [current]);

  return (
    <div className="mx-auto w-full max-w-[760px] select-none">
      {/* Status bar: sits in the flow above the question, so it never covers it. */}
      <div className={cn(
        "sticky top-0 z-20 mb-4 rounded-md border px-3 py-2.5 sm:px-4",
        lastWarning ? "border-rose-300 bg-danger-50 text-danger-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-100" : "bg-surface-card text-secondary",
      )}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13px]">
          <span className="flex items-center gap-1.5 font-medium">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            {lockOn
              ? lastWarning ? "Last warning: leaving the page now closes the exam." : `${remaining} warning${remaining === 1 ? "" : "s"} left before the exam closes`
              : "Leaving this page is recorded"}
          </span>
          <span className="flex items-center gap-3">
            {secondsLeft !== null && (
              <span className={cn(
                "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold tabular-nums",
                timeLow && !lastWarning && "bg-warning-50 text-warning-700 dark:bg-amber-950 dark:text-amber-100",
              )}>
                <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only">Time left: </span>
                <span aria-hidden="true">{fmtCountdown(secondsLeft)}</span>
                <span className="sr-only">{countdownSpoken(secondsLeft)}</span>
              </span>
            )}
            <span aria-live="polite" className="flex items-center gap-1">
              {save.state === "saving"
                ? <><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Saving…</>
                : save.state === "saved"
                  ? <><CheckCheck className="h-3.5 w-3.5" aria-hidden="true" /> Saved {save.at ? fmtTimeShort(save.at) : ""}</>
                  : null}
            </span>
            {canFullscreen && !isFullscreen && (
              <button type="button" onClick={onFullscreen} className="inline-flex items-center gap-1 rounded px-1.5 py-1 font-medium text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
                <Maximize className="h-3.5 w-3.5" aria-hidden="true" /> Full screen
              </button>
            )}
          </span>
        </div>
      </div>

      {/* Announced once, when the clock reaches the warning; the countdown itself is not a live region. */}
      <div role="alert" className="empty:hidden">
        {timeLow && (
          <p className="mb-4 rounded-md border border-amber-300 bg-warning-50 px-3 py-2.5 text-[14px] text-warning-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            <b>5 minutes or less left.</b> When the time runs out, the answers you have written are sent automatically.
          </p>
        )}
      </div>

      <section className="rounded-lg border bg-surface-card p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-medium text-primary"><bdi>{exam.title}</bdi></p>
          <p className="text-[13px] text-muted">{candidate}</p>
        </div>
        <div className="mt-3" aria-hidden="true">
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
            <div className="h-full rounded-full bg-brand-700 transition-[width] duration-normal dark:bg-brand-500" style={{ width: `${(done / total) * 100}%` }} />
          </div>
        </div>
        <p className="mt-1.5 text-[13px] text-secondary">{done} of {total} answered</p>

        <nav aria-label="Questions" className="mt-4">
          <ol className="flex flex-wrap gap-2">
            {exam.questions.map((_, i) => {
              const answered = !!(answers[i] ?? "").trim();
              return (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => setCurrent(i)}
                    aria-current={i === current ? "step" : undefined}
                    aria-label={`Question ${i + 1}, ${answered ? "answered" : "not answered"}`}
                    className={cn(
                      "grid h-10 w-10 place-items-center rounded-md border text-sm font-semibold transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2",
                      i === current && "ring-2 ring-brand-700 ring-offset-2 ring-offset-[var(--surface-card)] dark:ring-brand-400",
                      answered ? "border-brand-700 bg-brand-700 text-white dark:border-brand-500 dark:bg-brand-500 dark:text-brand-950" : "bg-surface-card text-secondary hover:bg-surface-page",
                    )}
                  >
                    {answered ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" /> : i + 1}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="mt-6 border-t border-muted pt-5">
          <h1 className="text-[13px] font-semibold text-muted">Question {current + 1} of {total}</h1>
          <label htmlFor="exam-answer" className="mt-1 block text-lg font-semibold leading-snug text-primary">{exam.questions[current].question}</label>
          <Textarea
            ref={areaRef}
            id="exam-answer"
            value={answers[current] ?? ""}
            onChange={e => onAnswer(current, e.target.value)}
            placeholder="Type your answer here"
            rows={8}
            autoComplete="off"
            spellCheck={false}
            className="mt-3 min-h-[180px] select-text text-base leading-7 sm:text-[15px]"
          />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <Button type="button" variant="outline" className="h-11" disabled={current === 0} onClick={() => setCurrent(c => c - 1)}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Previous
          </Button>
          {current < total - 1
            ? <Button type="button" className="h-11" onClick={() => setCurrent(c => c + 1)}>Next question <ArrowRight className="h-4 w-4" aria-hidden="true" /></Button>
            : <Button type="button" className="h-11" onClick={() => setConfirmOpen(true)}><Send className="h-4 w-4" aria-hidden="true" /> Submit exam</Button>}
        </div>
      </section>
      {current < total - 1 && (
        <p className="mt-3 text-center text-[13px] text-muted">
          Finished early? <button type="button" onClick={() => setConfirmOpen(true)} className="font-medium text-link underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">Submit exam</button>
        </p>
      )}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>{missing.length ? "Some questions have no answer" : "Submit your exam?"}</DialogTitle>
            <DialogDescription>
              {missing.length
                ? `${listQuestions(missing)} still need${missing.length === 1 ? "s" : ""} an answer. Every question needs an answer before you can submit.`
                : `All ${total} questions are answered. You submit once: after this your answers can't be changed.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>{missing.length ? "Close" : "Keep working"}</Button>
            {missing.length
              ? <Button onClick={() => { setConfirmOpen(false); setCurrent(missing[0] - 1); }}>Go to question {missing[0]}</Button>
              : <Button onClick={onSubmit} disabled={submitting}><Send className="h-4 w-4" aria-hidden="true" /> Submit exam</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
