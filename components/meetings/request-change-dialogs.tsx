"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { requestCancellation, requestReschedule, type VisitRequest } from "@/lib/requests-store";
import { fmtWeekdayDateYear, timeLabel, todayISO } from "@/lib/format";

const content = "w-[calc(100%-2rem)] max-w-md";

function When({ v }: { v: VisitRequest }) {
  return <>{v.projectName} with {v.clientName}, {fmtWeekdayDateYear(v.date)} at {timeLabel(v.time)}.</>;
}

export function RescheduleDialog({ visit, onClose }: { visit: VisitRequest; onClose: () => void }) {
  const [date, setDate] = useState(visit.date);
  const [time, setTime] = useState(visit.time || "");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ when?: string; reason?: string }>({});

  function submit() {
    const e: typeof errors = {};
    if (!date || !time) e.when = "Pick a new date and time.";
    else if (date < todayISO()) e.when = "The new date can't be in the past.";
    if (reason.trim().length < 5) e.reason = "Give a reason of at least 5 characters.";
    setErrors(e);
    if (Object.keys(e).length) return;
    requestReschedule(visit.id, date, time, reason);
    onClose();
  }

  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className={content}>
        <DialogHeader>
          <DialogTitle>Reschedule meeting</DialogTitle>
          <DialogDescription><When v={visit} /> The new time needs approval.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <FormField label="New date" required error={errors.when}>
            <DatePicker value={date} min={todayISO()} onChange={setDate} />
          </FormField>
          <FormField label="New time" htmlFor="resched-time" required>
            <Input id="resched-time" type="time" step={300} value={time} onChange={e => setTime(e.target.value)} className="text-base sm:text-sm" />
          </FormField>
        </div>
        <FormField label="Reason" htmlFor="resched-reason" required error={errors.reason}>
          <Textarea id="resched-reason" rows={3} value={reason} onChange={e => setReason(e.target.value)} aria-invalid={!!errors.reason}
            placeholder="Client asked to move it to the afternoon." className="text-base sm:text-sm" />
        </FormField>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Keep current time</Button>
          <Button onClick={submit}>Send for approval</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CancelMeetingDialog({ visit, onClose }: { visit: VisitRequest; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();

  function submit() {
    if (reason.trim().length < 10) { setError("Explain why in at least 10 characters."); return; }
    requestCancellation(visit.id, reason);
    onClose();
  }

  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className={content}>
        <DialogHeader>
          <DialogTitle>Cancel meeting</DialogTitle>
          <DialogDescription><When v={visit} /> Management approves the cancellation; until then the meeting stays booked.</DialogDescription>
        </DialogHeader>
        <FormField label="Why can't you attend?" htmlFor="cancel-reason" required error={error}>
          <Textarea id="cancel-reason" rows={3} value={reason} onChange={e => { setReason(e.target.value); setError(undefined); }} aria-invalid={!!error}
            placeholder="The client postponed their visit to Cairo." className="text-base sm:text-sm" />
        </FormField>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Keep meeting</Button>
          <Button variant="destructive" onClick={submit}>Request cancellation</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
