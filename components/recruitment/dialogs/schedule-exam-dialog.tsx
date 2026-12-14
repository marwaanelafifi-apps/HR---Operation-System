"use client";

import { useEffect, useState } from "react";
import { Lock, Plus, Trash2 } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { WAIcon } from "@/components/ui/wa-icon";
import { logAuditEvent } from "@/lib/audit-log";
import { addDaysISO, todayISO } from "@/lib/format";
import { isFutureSlot } from "@/lib/recruitment";
import { parseTimeLimit, TIME_LIMIT_MAX, TIME_LIMIT_MIN } from "@/lib/exam-view";
import { examLinkLogLabel } from "@/lib/recruitment-messages";
import { addExam, logCandidateComm, type JobApplication } from "@/lib/job-applications-store";
import { WA_BUTTON, examInviteUrl, openWhatsApp } from "../shared";
import { LockSettingsFields } from "./exam-dialogs";

/** Write and schedule an exam; optionally send its private link on WhatsApp straight away. */
export function ScheduleExamDialog({ app, open, onOpenChange }: { app: JobApplication; open: boolean; onOpenChange: (o: boolean) => void }) {
  const identity = useIdentity();
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [date, setDate] = useState(addDaysISO(1));
  const [time, setTime] = useState("10:00");
  const [questions, setQuestions] = useState<string[]>([""]);
  const [lockEnabled, setLockEnabled] = useState(true);
  const [allowedExits, setAllowedExits] = useState(1);
  const [timeLimit, setTimeLimit] = useState("");
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(""); setInstructions(""); setDate(addDaysISO(1)); setTime("10:00");
    setQuestions([""]); setLockEnabled(true); setAllowedExits(1); setTimeLimit(""); setTried(false);
  }, [open]);

  const hasQuestion = questions.some(q => q.trim());
  const future = isFutureSlot(date, time);
  const limit = parseTimeLimit(timeLimit);
  const missing = [!title.trim() && "a title", !hasQuestion && "at least one question", !future && "a time that has not passed", !limit.ok && "a valid time limit"].filter(Boolean) as string[];

  function schedule(sendOnWhatsApp: boolean) {
    setTried(true);
    if (missing.length || !limit.ok) return;
    const exam = addExam(app.id, {
      title: title.trim(),
      instructions: instructions.trim(),
      questions: questions.filter(q => q.trim()).map(q => ({ question: q.trim() })),
      scheduledAt: `${date}T${time}:00`,
      notes: "",
      lockEnabled,
      allowedExits,
      ...(limit.minutes ? { timeLimitMinutes: limit.minutes } : {}),
    }, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "exam_scheduled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Exam scheduled: ${title.trim()}`, details: `${app.fullName} · ${app.jobTitle} — ${date} ${time} · ${limit.minutes ? `${limit.minutes} min` : "no time limit"}` });
    if (sendOnWhatsApp && app.phone) {
      openWhatsApp(examInviteUrl(app, exam));
      logCandidateComm(app.id, { type: "exam_link", label: examLinkLogLabel(title.trim(), date), sentAt: new Date().toISOString(), sentByName: identity.employeeName });
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Schedule exam</DialogTitle>
          <DialogDescription>{app.fullName} · {app.jobTitle}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); schedule(false); }}>
          <FormField label="Exam title" htmlFor="ex-title" required error={tried && !title.trim() ? "Give the exam a title." : undefined}>
            <Input id="ex-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Sales assessment" />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Date" required><DatePicker value={date} onChange={setDate} min={todayISO()} ariaLabel="Exam date" /></FormField>
            <FormField label="Time" htmlFor="ex-time" required error={tried && !future ? "Pick a time that has not passed yet." : undefined}><Input id="ex-time" type="time" value={time} onChange={e => setTime(e.target.value)} /></FormField>
          </div>
          <FormField label="Time limit in minutes (optional)" htmlFor="ex-limit"
            error={tried && !limit.ok ? limit.error : undefined}
            help={`Leave empty for no time limit. ${TIME_LIMIT_MIN}–${TIME_LIMIT_MAX} minutes, counted from Start; at zero the answers so far are sent.`}>
            <Input id="ex-limit" inputMode="numeric" value={timeLimit} onChange={e => setTimeLimit(e.target.value)} placeholder="No time limit" className="sm:w-48"
              aria-invalid={tried && !limit.ok} aria-describedby={tried && !limit.ok ? "ex-limit-error" : "ex-limit-help"} />
          </FormField>
          <FormField label="Instructions" htmlFor="ex-instr">
            <Textarea id="ex-instr" rows={3} value={instructions} onChange={e => setInstructions(e.target.value)} placeholder="What the candidate should know before starting" />
          </FormField>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-primary">Questions<span className="ml-0.5 text-danger-500">*</span></legend>
            <ol className="space-y-2">
              {questions.map((q, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span aria-hidden className="w-5 shrink-0 text-right text-sm tabular-nums text-muted">{i + 1}.</span>
                  <Input aria-label={`Question ${i + 1}`} value={q} placeholder={`Question ${i + 1}`}
                    onChange={e => setQuestions(prev => prev.map((p, j) => (j === i ? e.target.value : p)))} />
                  {questions.length > 1 && (
                    <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label={`Remove question ${i + 1}`}
                      onClick={() => setQuestions(prev => prev.filter((_, j) => j !== i))}>
                      <Trash2 aria-hidden className="h-4 w-4" />
                    </Button>
                  )}
                </li>
              ))}
            </ol>
            <Button type="button" variant="ghost" size="sm" onClick={() => setQuestions(prev => [...prev, ""])}><Plus aria-hidden className="h-4 w-4" /> Add question</Button>
            {tried && !hasQuestion && <p className="text-xs text-danger-700">Add at least one question.</p>}
          </fieldset>

          <fieldset className="space-y-3 rounded-md border border-border p-4">
            <legend className="flex items-center gap-1.5 px-1 text-sm font-semibold text-primary"><Lock aria-hidden className="h-4 w-4 text-brand-700 dark:text-brand-400" /> Anti-cheating lock</legend>
            <LockSettingsFields idPrefix="ex" lockEnabled={lockEnabled} allowedExits={allowedExits} onLock={setLockEnabled} onExits={setAllowedExits} />
          </fieldset>

          {tried && missing.length > 0 && <p role="alert" className="text-sm text-danger-700 dark:text-rose-300">Still needed: {missing.join(" and ")}.</p>}
          {app.phone && (
            <div className="space-y-1">
              <p className="text-xs text-muted">WhatsApp opens a chat with {app.phone} with the exam title, date, time and link ready to send.</p>
              <PrototypeLinkNote />
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            {app.phone ? (
              <>
                <Button type="submit" variant="outline">Schedule only</Button>
                <Button type="button" className={WA_BUTTON} onClick={() => schedule(true)}><WAIcon className="h-4 w-4" /> Schedule &amp; send</Button>
              </>
            ) : (
              <Button type="submit">Schedule exam</Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
