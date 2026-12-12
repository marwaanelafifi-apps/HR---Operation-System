"use client";

import { useId, useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { readAttendanceRecord, writeAttendanceRecord } from "@/lib/attendance-store";
import { logAuditEvent } from "@/lib/audit-log";
import { canChooseOn, coverRestCheck, coverRestExcuse, dayPay, minutesLabel, type WindowKind } from "@/lib/excuse-payroll";
import { fmtTimeShort, timeLabel } from "@/lib/format";
import { activeAllocations, closedReason } from "@/lib/payroll-store";
import { addExcuse, excuseMinutesLeftFor, excusesOf, type RequestOwner } from "@/lib/requests-store";
import { deductionLabel, loadWorkSchedule } from "@/lib/work-schedule";

type Props = {
  /** The window to decide: the late arrival or the early departure of `ds`. */
  kind: WindowKind;
  ds: string;
  owner: RequestOwner;
  onClose: () => void;
  /** Where focus goes when the dialog closes (the status heading). */
  returnFocusTo?: () => void;
};

type Done = { kind: "excuse"; minutes: number; auto: boolean } | { kind: "deduct"; label: string };

/**
 * Same-day choice for late or early minutes no excuse covers (rules of 2026-12-12, section 3):
 * use excuse time for exactly those minutes (HR approves; 30 minutes or less is approved automatically),
 * accept the deduction the table gives (shown before confirming; excuse time untouched), or decide later
 * (the day shows "Needs a decision" until it ends, then the normal deduction applies).
 */
export function LateExcusePopup({ kind, ds, owner, onClose, returnFocusTo }: Props) {
  const reasonId = useId();
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState("");

  const view = useMemo(() => {
    const schedule = loadWorkSchedule();
    const record = readAttendanceRecord(ds, owner.employeeId);
    const pay = dayPay(ds, record, schedule, { excuses: excusesOf(owner), monthEnd: activeAllocations(owner.employeeId, ds.slice(0, 7)) });
    const w = pay.windows.find(x => x.kind === kind) ?? null;
    return { record, w, left: excuseMinutesLeftFor(owner, ds.slice(0, 7)) };
    // Recomputed when the dialog opens; a decision closes it.
  }, [ds, kind, owner]);

  const { record, w, left } = view;
  const late = kind === "late";
  const closed = closedReason(ds);
  const open = !!w && canChooseOn(ds) && !closed;

  function saveNote() {
    const text = reason.trim();
    if (!text) return;
    const rec = readAttendanceRecord(ds, owner.employeeId);
    writeAttendanceRecord({ ...rec, [late ? "deductionNote" : "earlyNote"]: text }, ds, owner.employeeId);
  }

  function useHours() {
    setTried(true);
    if (!w || !reason.trim()) return;
    const cover = coverRestExcuse(w);
    const res = addExcuse({ employeeId: owner.employeeId, employeeName: owner.employeeName, date: ds, slot: cover.slot, fromTime: cover.fromTime, toTime: cover.toTime, reason: reason.trim() });
    if (!res.ok) { setError(res.reason); return; }
    saveNote();
    setDone({ kind: "excuse", minutes: cover.minutes, auto: res.autoApproved });
  }

  function acceptDeduction() {
    if (!w) return;
    const rec = readAttendanceRecord(ds, owner.employeeId);
    writeAttendanceRecord({ ...rec, [late ? "lateChoice" : "earlyChoice"]: "deduct" }, ds, owner.employeeId);
    saveNote();
    logAuditEvent({
      category: "payroll", action: late ? "late_deduction_accepted" : "early_deduction_accepted",
      actorId: owner.employeeId, actorName: owner.employeeName, subjectId: owner.employeeId, subjectName: owner.employeeName,
      description: `Accepted ${deductionLabel(w.wouldDeduct)} deduction for ${w.uncovered} min ${late ? "late" : "early"} on ${ds}`,
    });
    setDone({ kind: "deduct", label: deductionLabel(w.wouldDeduct) });
  }

  const stampAt = late ? record.checkIn?.at : record.checkOut?.at;
  const covered = w ? w.approved + w.pending + w.monthEnd : 0;
  const check = w ? coverRestCheck(w.uncovered, left) : null;

  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-md"
        onOpenAutoFocus={e => { if (!done) { e.preventDefault(); document.getElementById(reasonId)?.focus(); } }}
        onCloseAutoFocus={e => { if (returnFocusTo) { e.preventDefault(); returnFocusTo(); } }}>
        {done ? (
          <>
            <DialogHeader>
              <CheckCircle2 className="h-8 w-8 text-success-700 dark:text-emerald-300" aria-hidden />
              <DialogTitle>{done.kind === "excuse" ? (done.auto ? "Excuse approved" : "Excuse sent") : "Deduction accepted"}</DialogTitle>
              <DialogDescription>
                {done.kind === "excuse"
                  ? done.auto
                    ? `${minutesLabel(done.minutes)} of excuse time used. Excuses of 30 minutes or less are approved automatically, so nothing is deducted for these minutes.`
                    : `${minutesLabel(done.minutes)} of excuse time is held while HR decides. The day shows "Excuse pending"; if HR declines, the deduction applies and the time comes back.`
                  : `${done.label} is deducted for this day. Your excuse time is untouched.`}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter><Button onClick={onClose}>Done</Button></DialogFooter>
          </>
        ) : !w || !open ? (
          <>
            <DialogHeader>
              <DialogTitle>{late ? "Late arrival" : "Early departure"}</DialogTitle>
              <DialogDescription>{closed ?? (w ? "The choice was open only on the day itself; the normal deduction applies. Finance can still use unused excuse time at month end." : "Nothing to decide for this day.")}</DialogDescription>
            </DialogHeader>
            <DialogFooter><Button onClick={onClose}>Close</Button></DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{late ? `You are ${minutesLabel(w.minutes)} late today` : `You left ${minutesLabel(w.minutes)} early today`}</DialogTitle>
              <DialogDescription>
                {stampAt ? `${late ? "Checked in" : "Checked out"} at ${fmtTimeShort(stampAt)}. ` : ""}
                {covered > 0 ? `Your excuse covers ${minutesLabel(covered)}; ${minutesLabel(w.uncovered)} are not covered. ` : ""}
                You have {minutesLabel(left)} of excuse time left this month.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div>
                <label htmlFor={reasonId} className="text-sm font-medium text-primary">Reason</label>
                <p className="text-xs text-muted">Needed to use excuse time; optional if you accept the deduction.</p>
                <Textarea id={reasonId} rows={2} className="mt-1.5" value={reason} dir="auto"
                  placeholder={late ? "For example: traffic, a medical appointment" : "For example: a family matter, an appointment"}
                  aria-invalid={tried && !reason.trim()} aria-describedby={tried && !reason.trim() ? `${reasonId}-err` : undefined}
                  onChange={e => setReason(e.target.value)} />
                {tried && !reason.trim() && <p id={`${reasonId}-err`} className="mt-1 text-xs text-danger-700 dark:text-rose-300">Say briefly why, to use excuse time.</p>}
              </div>

              <div className="rounded-md border border-border p-3">
                <p className="text-sm font-medium text-primary">{covered > 0 ? `Cover the remaining ${minutesLabel(w.uncovered)} with excuse time` : `Use ${minutesLabel(w.uncovered)} of my excuse time`}</p>
                <p className="mt-0.5 text-xs text-secondary">
                  {coverRestExcuse(w).fromTime && `${timeLabel(coverRestExcuse(w).fromTime)} – ${timeLabel(coverRestExcuse(w).toTime)}. `}
                  {check?.ok ? `${minutesLabel(left)} left → ${minutesLabel(left - w.uncovered)} after. HR approves; 30 minutes or less is approved automatically.` : check?.reason}
                </p>
                <Button className="mt-2 w-full sm:w-auto" onClick={useHours} disabled={!check?.ok}>Use excuse time</Button>
              </div>

              <div className="rounded-md border border-border p-3">
                <p className="text-sm font-medium text-primary">Accept the deduction</p>
                <p className="mt-0.5 text-xs text-secondary">This will deduct {deductionLabel(w.wouldDeduct)} for the {minutesLabel(w.uncovered)} not covered. Your excuse time is not used.</p>
                <Button variant="outline" className="mt-2 w-full sm:w-auto" onClick={acceptDeduction}>Accept {deductionLabel(w.wouldDeduct)} deduction</Button>
              </div>
              {error && <p role="alert" className="text-sm text-danger-700 dark:text-rose-300">{error}</p>}
            </div>

            <DialogFooter>
              <Button variant="ghost" onClick={onClose}>Decide later</Button>
            </DialogFooter>
            <p className="text-xs text-muted">Decide later: nothing is deducted or used now. You can still choose from the day on your Month view until the end of today; after that the deduction applies.</p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
