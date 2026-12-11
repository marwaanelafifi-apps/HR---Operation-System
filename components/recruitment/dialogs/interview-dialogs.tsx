"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { logAuditEvent } from "@/lib/audit-log";
import { todayISO } from "@/lib/format";
import { isFutureSlot } from "@/lib/recruitment";
import { completeInterview, rescheduleInterview, type Interview, type JobApplication } from "@/lib/job-applications-store";
import { cn } from "@/lib/utils";

type Choice<T extends string> = { value: T; label: string; tone: string };

function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T | ""; onChange: (v: T) => void; options: Choice<T>[] }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(o => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cn("h-9 rounded-md border px-3 text-sm font-semibold transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600",
            value === o.value ? o.tone : "border-border text-secondary hover:bg-brand-25 dark:hover:bg-slate-800")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Record the outcome of a round. Nothing is preselected; Failed is said to reject the application. */
export function CompleteInterviewDialog({ app, interview, onOpenChange, onDone }: {
  app: JobApplication; interview: Interview | null; onOpenChange: (o: boolean) => void;
  onDone?: (info: { round: number; result: "Passed" | "Failed" }) => void;
}) {
  const identity = useIdentity();
  const [result, setResult] = useState<"Passed" | "Failed" | "">("");
  const [recommendation, setRecommendation] = useState<"Hire" | "Hold" | "No Hire" | "">("");
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [tried, setTried] = useState(false);

  useEffect(() => { if (interview) { setResult(""); setRecommendation(""); setRating(0); setFeedback(""); setTried(false); } }, [interview]);

  const missing = [!result && "result", !feedback.trim() && "interview notes"].filter(Boolean) as string[];

  function submit() {
    setTried(true);
    if (!interview || missing.length || !result) return;
    const rec = recommendation || undefined;
    completeInterview(app.id, interview.id, feedback, result, rating || undefined, rec, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "interview_completed", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview completed: ${result}${rec ? ` · ${rec}` : ""}${rating ? ` · ${rating}/5` : ""}`, details: `${app.fullName} · ${app.jobTitle}${feedback ? ` — "${feedback}"` : ""}` });
    onDone?.({ round: interview.round, result });
    onOpenChange(false);
  }

  // Allowed, but worth a second look before saving.
  const contradiction = (result === "Failed" && recommendation === "Hire") || (result === "Passed" && recommendation === "No Hire");

  return (
    <Dialog open={!!interview} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Complete round {interview?.round}</DialogTitle>
          <DialogDescription>{app.fullName} · with {interview?.interviewerName}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); submit(); }}>
          <FormField label="Result" required error={tried && !result ? "Choose Passed or Failed." : undefined}
            help={result === "Failed" ? "Failed moves the application to Rejected. You can then send the candidate the standard message." : undefined}>
            <Segmented label="Result" value={result} onChange={setResult} options={[
              { value: "Passed", label: "Passed", tone: "border-success-500 bg-success-50 text-success-700 dark:bg-emerald-950 dark:text-emerald-300" },
              { value: "Failed", label: "Failed", tone: "border-danger-500 bg-danger-50 text-danger-700 dark:bg-rose-950 dark:text-rose-300" },
            ]} />
          </FormField>
          <FormField label="Recommendation">
            <Segmented label="Recommendation" value={recommendation} onChange={setRecommendation} options={[
              { value: "Hire", label: "Hire", tone: "border-success-500 bg-success-50 text-success-700 dark:bg-emerald-950 dark:text-emerald-300" },
              { value: "Hold", label: "Hold", tone: "border-warning-500 bg-warning-50 text-warning-700 dark:bg-amber-950 dark:text-amber-300" },
              { value: "No Hire", label: "No hire", tone: "border-danger-500 bg-danger-50 text-danger-700 dark:bg-rose-950 dark:text-rose-300" },
            ]} />
          </FormField>
          {contradiction && (
            <p role="status" className="-mt-2 text-sm text-warning-700 dark:text-amber-300">
              {result === "Failed" ? "Failed with a Hire recommendation: is that right?" : "Passed with a No hire recommendation: is that right?"}
            </p>
          )}
          <FormField label="Rating">
            <div role="radiogroup" aria-label="Rating" className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map(s => (
                <button key={s} type="button" role="radio" aria-checked={rating === s} aria-label={`${s} of 5`} onClick={() => setRating(s === rating ? 0 : s)}
                  className="rounded-sm p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
                  <Star aria-hidden className={cn("h-6 w-6", s <= rating ? "fill-amber-400 text-amber-500" : "text-slate-300 dark:text-slate-600")} />
                </button>
              ))}
              <span className="ml-2 text-sm text-muted">{rating ? `${rating}/5` : "Optional"}</span>
            </div>
          </FormField>
          <FormField label="Interview notes" htmlFor="iv-notes" required help="Internal: never sent to the candidate." error={tried && !feedback.trim() ? "Write a few words about the interview." : undefined}>
            <Textarea id="iv-notes" rows={4} value={feedback} onChange={e => setFeedback(e.target.value)} placeholder="Strengths, concerns, anything the next interviewer should know" />
          </FormField>
          {tried && missing.length > 0 && <p role="alert" className="text-sm text-danger-700 dark:text-rose-300">Still needed: {missing.join(" and ")}.</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">Save result</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Move a pending round. Starts from the round's current date and time. */
export function RescheduleDialog({ app, interview, onOpenChange, onDone }: {
  app: JobApplication; interview: Interview | null; onOpenChange: (o: boolean) => void;
  onDone: (info: { round: number; date: string; time: string }) => void;
}) {
  const identity = useIdentity();
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState("10:00");

  useEffect(() => {
    if (!interview) return;
    setDate(interview.date >= todayISO() ? interview.date : todayISO());
    setTime(interview.time);
    setTried(false);
  }, [interview]);

  const [tried, setTried] = useState(false);
  const future = isFutureSlot(date, time);

  function save() {
    setTried(true);
    if (!interview || !future) return;
    rescheduleInterview(app.id, interview.id, date, time, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "interview_rescheduled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview Round ${interview.round} rescheduled to ${date} ${time}`, details: app.jobTitle });
    onDone({ round: interview.round, date, time });
    onOpenChange(false);
  }

  return (
    <Dialog open={!!interview} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reschedule round {interview?.round}</DialogTitle>
          <DialogDescription>You can notify {app.fullName.split(" ")[0]} on WhatsApp afterwards.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); save(); }}>
          <FormField label="New date" required><DatePicker value={date} onChange={setDate} min={todayISO()} ariaLabel="New date" /></FormField>
          <FormField label="New time" htmlFor="rs-time" required error={tried && !future ? "Pick a time that has not passed yet." : undefined}><Input id="rs-time" type="time" value={time} onChange={e => setTime(e.target.value)} /></FormField>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">Reschedule</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
