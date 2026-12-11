"use client";

import { useId } from "react";
import { CheckCircle2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { readAttendanceRecord, writeAttendanceRecord } from "@/lib/attendance-store";
import { localDateISO, timeLabel } from "@/lib/format";
import { addExcuse, autoDeductDelay, getRemainingExcuseHours, type RequestOwner } from "@/lib/requests-store";
import { deductionLabel } from "@/lib/work-schedule";

export type LatePopupState = {
  kind: "in" | "out";
  delayMinutes: number;
  deductionFrac: number;
  excuseReason: string;
  stampTime: string;
  rawStampHHMM: string;
  scheduledEndTime?: string;
  excuseHours: number;
};

type Props = {
  popup: LatePopupState;
  setPopup: (update: (p: LatePopupState | null) => LatePopupState | null) => void;
  submitted: boolean;
  onSubmitted: () => void;
  owner: RequestOwner;
  /** Where focus goes when the dialog closes (the status heading). */
  returnFocusTo?: () => void;
};

/** Saves the reason on today's record so the calendar and Finance can show it. */
function saveNote(kind: "in" | "out", reason: string) {
  if (!reason) return;
  const rec = readAttendanceRecord();
  writeAttendanceRecord({ ...rec, [kind === "out" ? "earlyNote" : "deductionNote"]: reason });
}

/**
 * Late arrival / early departure: send an excuse (HR decides) or use the excuse balance now.
 * "Decide later" closes it: the stamp is already saved and nothing else is recorded.
 */
export function LateExcusePopup({ popup, setPopup, submitted, onSubmitted, owner, returnFocusTo }: Props) {
  const reasonId = useId();
  const remaining = getRemainingExcuseHours(owner);
  const maxHours = Math.min(remaining, 4);
  const canExcuse = remaining > 0;
  const reason = popup.excuseReason.trim();
  const late = popup.kind === "in";
  const close = () => setPopup(() => null);

  function sendExcuse() {
    addExcuse({
      employeeId: owner.employeeId,
      employeeName: owner.employeeName,
      date: localDateISO(),
      slot: late ? "Morning" : "Evening",
      reason,
      hoursUsed: popup.excuseHours,
      delayMinutes: popup.delayMinutes,
      ...(!late && popup.scheduledEndTime ? { fromTime: popup.rawStampHHMM, toTime: popup.scheduledEndTime } : {}),
    });
    saveNote(popup.kind, reason);
    onSubmitted();
  }

  function accept() {
    autoDeductDelay(owner, popup.delayMinutes);
    saveNote(popup.kind, reason);
    close();
  }

  return (
    <Dialog open onOpenChange={o => { if (!o) close(); }}>
      <DialogContent className="sm:max-w-md"
        onOpenAutoFocus={e => { e.preventDefault(); document.getElementById(reasonId)?.focus(); }}
        onCloseAutoFocus={e => { if (returnFocusTo) { e.preventDefault(); returnFocusTo(); } }}>
        {submitted ? (
          <>
            <DialogHeader>
              <CheckCircle2 className="h-8 w-8 text-success-700 dark:text-emerald-300" aria-hidden />
              <DialogTitle>Excuse sent</DialogTitle>
              <DialogDescription>HR decides; you will see the decision in My requests and the bell. In this prototype the late-arrival deduction on your month stays as shown until payroll is connected.</DialogDescription>
            </DialogHeader>
            <DialogFooter><Button onClick={close}>Done</Button></DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{late ? "You checked in late" : "You checked out early"}</DialogTitle>
              <DialogDescription>
                {late ? `Checked in at ${popup.stampTime}` : `Checked out at ${popup.stampTime}${popup.scheduledEndTime ? `; your shift ends at ${timeLabel(popup.scheduledEndTime)}` : ""}`}
                {` · ${late ? "late" : "early"} by ${popup.delayMinutes} min`}
                {popup.deductionFrac > 0 ? ` · ${deductionLabel(popup.deductionFrac)} deduction applies` : ""}.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              {canExcuse ? (
                <div>
                  <p className="text-sm font-medium text-primary">Hours to excuse</p>
                  <p className="text-xs text-muted">{remaining} h of excuse time left this month; at most {maxHours} h for one excuse.</p>
                  <div className="mt-2 flex items-center gap-3">
                    <Button type="button" variant="outline" size="icon" className="h-11 w-11" aria-label="Half an hour less"
                      disabled={popup.excuseHours <= 0.5}
                      onClick={() => setPopup(p => p ? { ...p, excuseHours: Math.max(0.5, +(p.excuseHours - 0.5).toFixed(1)) } : p)}>
                      <Minus className="h-4 w-4" />
                    </Button>
                    <p className="min-w-16 text-center text-xl font-semibold tabular-nums text-primary" aria-live="polite">{popup.excuseHours} h</p>
                    <Button type="button" variant="outline" size="icon" className="h-11 w-11" aria-label="Half an hour more"
                      disabled={popup.excuseHours >= maxHours}
                      onClick={() => setPopup(p => p ? { ...p, excuseHours: Math.min(maxHours, +(p.excuseHours + 0.5).toFixed(1)) } : p)}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="rounded-md border border-amber-200 bg-warning-50 px-3 py-2 text-sm text-warning-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
                  Your excuse time for this month is used up, so an excuse cannot be sent.
                </p>
              )}
              <div>
                <label htmlFor={reasonId} className="text-sm font-medium text-primary">Reason</label>
                <p className="text-xs text-muted">Needed to send an excuse; optional if you accept the deduction.</p>
                <Textarea id={reasonId} rows={2} className="mt-1.5" value={popup.excuseReason}
                  placeholder={late ? "For example: traffic, a medical appointment" : "For example: a family matter, an appointment"}
                  onChange={e => setPopup(p => p ? { ...p, excuseReason: e.target.value } : p)} />
              </div>
            </div>

            {canExcuse && <p id={`${reasonId}-cost`} className="text-xs text-muted">Accepting also uses up to {Math.round(Math.min(popup.delayMinutes, remaining * 60))} min of this month&apos;s excuse time.</p>}
            <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              <Button variant="ghost" onClick={close}>Decide later</Button>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button variant="outline" onClick={accept} aria-describedby={`${reasonId}-cost`}>Accept deduction</Button>
                <Button onClick={sendExcuse} disabled={!canExcuse || !reason}>Send excuse</Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
