"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { WAIcon } from "@/components/ui/wa-icon";
import { logAuditEvent } from "@/lib/audit-log";
import { loadEmployees } from "@/lib/employees-store";
import { addDaysISO, fmtDateGB, fmtWeekdayDateYear, timeLabel, todayISO } from "@/lib/format";
import { loadOffice } from "@/lib/office-location";
import { canAddNextRound, isFutureSlot, nextRoundNumber } from "@/lib/recruitment";
import { interviewInviteLogLabel, nextRoundInviteLogLabel, nextRoundInviteText, waSendUrl } from "@/lib/recruitment-messages";
import { addInterview, logCandidateComm, type JobApplication } from "@/lib/job-applications-store";
import { WA_BUTTON, interviewInviteUrl, openWhatsApp } from "../shared";

const INTERVIEWER_ROLES = ["CEO / Owner", "Sales Manager", "Operations Admin"];

type Slot = { date: string; time: string; interviewerId: string };
type Booked = { round: number; date: string; time: string; interviewerName: string };

function SlotFields({ idPrefix, slot, onChange, interviewers, tried, timeError }: {
  idPrefix: string; slot: Slot; onChange: (s: Slot) => void; interviewers: { id: string; name: string; role: string }[]; tried: boolean; timeError?: string;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label="Date" required><DatePicker value={slot.date} onChange={date => onChange({ ...slot, date })} min={todayISO()} ariaLabel="Date" /></FormField>
      <FormField label="Time" htmlFor={`${idPrefix}-time`} required error={tried ? timeError : undefined}><Input id={`${idPrefix}-time`} type="time" value={slot.time} onChange={e => onChange({ ...slot, time: e.target.value })} /></FormField>
      <FormField label="Interviewer" htmlFor={`${idPrefix}-who`} required className="sm:col-span-2" error={tried && !slot.interviewerId ? "Choose who runs the interview." : undefined}>
        <Select value={slot.interviewerId} onValueChange={interviewerId => onChange({ ...slot, interviewerId })}>
          <SelectTrigger id={`${idPrefix}-who`}><SelectValue placeholder="Select interviewer" /></SelectTrigger>
          <SelectContent>
            {interviewers.map(e => <SelectItem key={e.id} value={e.id}>{e.name} · {e.role}</SelectItem>)}
          </SelectContent>
        </Select>
      </FormField>
    </div>
  );
}

/** Book the next round (and optionally the one after it), then offer the WhatsApp invite. */
export function ScheduleInterviewDialog({ app, open, onOpenChange }: { app: JobApplication; open: boolean; onOpenChange: (o: boolean) => void }) {
  const identity = useIdentity();
  const interviewers = useMemo(
    () => (open ? loadEmployees().filter(e => INTERVIEWER_ROLES.includes(e.role)).map(e => ({ id: e.id, name: e.name, role: e.role })) : []),
    [open],
  );
  const [round, setRound] = useState(1);
  // After a passed round the invite names the interviewer (the original "next round" message).
  const [nextMode, setNextMode] = useState(false);
  const [first, setFirst] = useState<Slot>({ date: addDaysISO(1), time: "10:00", interviewerId: "" });
  const [addSecond, setAddSecond] = useState(false);
  const [second, setSecond] = useState<Slot>({ date: addDaysISO(1), time: "14:00", interviewerId: "" });
  const [tried, setTried] = useState(false);
  const [booked, setBooked] = useState<Booked | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRound(nextRoundNumber(app));
    setNextMode(canAddNextRound(app));
    setFirst({ date: addDaysISO(1), time: "10:00", interviewerId: "" });
    setAddSecond(false);
    setSecond({ date: addDaysISO(1), time: "14:00", interviewerId: "" });
    setTried(false);
    setBooked(null);
    setSent(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- reset only when the dialog opens

  const nameOf = (id: string) => interviewers.find(e => e.id === id)?.name ?? "";
  const firstTimeError = isFutureSlot(first.date, first.time) ? undefined : "Pick a time that has not passed yet.";
  const secondTimeError = !isFutureSlot(second.date, second.time) ? "Pick a time that has not passed yet."
    : `${second.date}T${second.time}` <= `${first.date}T${first.time}` ? `Round ${round + 1} must come after round ${round}.` : undefined;
  const valid = (s: Slot, timeError?: string) => !!s.interviewerId && !timeError;

  function book(s: Slot, r: number) {
    const name = nameOf(s.interviewerId);
    addInterview(app.id, { date: s.date, time: s.time, interviewerId: s.interviewerId, interviewerName: name, round: r, feedback: "", result: "Pending" }, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "interview_scheduled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview Round ${r} scheduled`, details: `${app.fullName} · ${app.jobTitle} — ${fmtDateGB(s.date)} ${timeLabel(s.time)} with ${name}` });
  }

  function submit() {
    setTried(true);
    if (!valid(first, firstTimeError) || (addSecond && !valid(second, secondTimeError))) return;
    book(first, round);
    if (addSecond && !nextMode) book(second, round + 1);
    setBooked({ round, date: first.date, time: first.time, interviewerName: nameOf(first.interviewerId) });
  }

  function sendInvite() {
    if (!booked) return;
    if (nextMode) {
      openWhatsApp(waSendUrl(app.phone, nextRoundInviteText(app, booked.round, booked.date, booked.time, booked.interviewerName, loadOffice().name)));
      logCandidateComm(app.id, { type: "interview_invite", label: nextRoundInviteLogLabel(booked.round, booked.date, booked.time), sentAt: new Date().toISOString(), sentByName: identity.employeeName });
    } else {
      openWhatsApp(interviewInviteUrl(app, booked.date, booked.time, booked.round));
      logCandidateComm(app.id, { type: "interview_invite", label: interviewInviteLogLabel(booked.round, booked.date, booked.time), sentAt: new Date().toISOString(), sentByName: identity.employeeName });
    }
    setSent(true);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{booked ? "Interview scheduled" : `Schedule interview · round ${round}`}</DialogTitle>
          <DialogDescription>{app.fullName} · {app.jobTitle}</DialogDescription>
        </DialogHeader>

        {booked ? (
          <div className="space-y-4">
            <p className="flex items-start gap-2 rounded-md bg-success-50 p-3 text-sm text-success-700 dark:bg-emerald-950 dark:text-emerald-300">
              <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Round {booked.round} on {fmtWeekdayDateYear(booked.date)} at {timeLabel(booked.time)} with {booked.interviewerName}.{addSecond && !nextMode ? ` Round ${booked.round + 1} booked too.` : ""}</span>
            </p>
            {sent && <p role="status" className="text-sm text-muted">Invite opened in WhatsApp and logged in Comms.</p>}
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
              {app.phone && <Button className={WA_BUTTON} onClick={sendInvite}><WAIcon className="h-4 w-4" /> {sent ? "Send again" : "Send invite on WhatsApp"}</Button>}
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-5" onSubmit={e => { e.preventDefault(); submit(); }}>
            {interviewers.length === 0 && <p className="text-sm text-danger-700 dark:text-rose-300">No interviewer available: add a CEO / Owner, Sales Manager or Operations Admin first.</p>}
            <SlotFields idPrefix="iv1" slot={first} onChange={setFirst} interviewers={interviewers} tried={tried} timeError={firstTimeError} />
            {!nextMode && (
              <>
                <div className="flex items-center gap-2">
                  <Checkbox id="iv-second" checked={addSecond} onCheckedChange={v => setAddSecond(v === true)} />
                  <label htmlFor="iv-second" className="text-sm text-primary">Also schedule round {round + 1}</label>
                </div>
                {addSecond && (
                  <fieldset className="space-y-3 rounded-md border border-border p-4">
                    <legend className="px-1 text-sm font-semibold text-primary">Round {round + 1}</legend>
                    <SlotFields idPrefix="iv2" slot={second} onChange={setSecond} interviewers={interviewers} tried={tried} timeError={secondTimeError} />
                  </fieldset>
                )}
              </>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" disabled={interviewers.length === 0}>{addSecond && !nextMode ? "Schedule interviews" : "Schedule interview"}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
