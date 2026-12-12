"use client";

import { useState } from "react";
import Link from "next/link";
import { Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Section } from "@/components/ui/section";
import type { DayRecord } from "@/lib/attendance-store";
import { adjustmentsOn, clockLabel, stampSource, workedLabel } from "@/lib/attendance-view";
import { deductionsForEmployeeInMonth } from "@/lib/crm-store";
import { fmtTimeShort, localDateISO } from "@/lib/format";
import { hrTabHref } from "@/lib/hr-tabs";
import type { OfficeLocation } from "@/lib/office-location";
import { minutesLabel, PAY_STATE_LABEL, type DayPay, type WindowKind } from "@/lib/excuse-payroll";
import { deductionLabel, type WorkSchedule } from "@/lib/work-schedule";
import { Line } from "./parts";

type TodayProps = {
  employeeId: string;
  record: DayRecord;
  workSchedule: WorkSchedule | null;
  shiftText: string;
  /** Today's late / early minutes after excuses and choices. */
  pay: DayPay;
  /** Opens the same-day choice for a window that still needs one. */
  onDecide: (kind: WindowKind) => void;
  onReset: () => void;
};

/** Shift, stamps (with where they came from), worked time and today's deductions / bonuses with times. */
export function TodayCard({ employeeId, record, workSchedule, shiftText, pay, onDecide, onReset }: TodayProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const now = new Date();
  const today = adjustmentsOn(deductionsForEmployeeInMonth(employeeId, now.getFullYear(), now.getMonth()), localDateISO(now));
  const windows = workSchedule ? pay.windows.filter(w => w.state !== "no-deduction") : [];
  const hasDeductions = today.deductions.length > 0 || windows.length > 0;

  return (
    <Section title="Today">
      <dl className="space-y-3 text-sm">
        <Line label="Shift" value={shiftText} />
        <Line label="Check-in" value={record.checkIn ? clockLabel(record.checkIn.at) : "—"} note={record.checkIn ? stampSource(record.checkIn) : undefined} />
        <Line label="Check-out" value={record.checkOut ? clockLabel(record.checkOut.at) : "—"} note={record.checkOut ? stampSource(record.checkOut) : undefined} />
        <Line label="Worked" value={workedLabel(record)} />
      </dl>

      {hasDeductions && (
        <section aria-labelledby="today-deductions" className="mt-5">
          <h3 id="today-deductions" className="text-sm font-semibold text-danger-700 dark:text-rose-300">Deductions today</h3>
          <ul className="mt-1 divide-y">
            {windows.map(w => (
              <li key={w.kind} className="flex items-start justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 text-secondary">
                  {w.kind === "late" ? "Late arrival" : "Early departure"} · {minutesLabel(w.minutes)}
                  {(w.kind === "late" ? record.checkIn : record.checkOut) && <span className="block text-xs text-muted">{w.kind === "late" ? "Checked in" : "Checked out"} at {fmtTimeShort((w.kind === "late" ? record.checkIn : record.checkOut)!.at)}</span>}
                  <span className="block text-xs text-primary">{PAY_STATE_LABEL[w.state]}{w.approved + w.pending + w.monthEnd > 0 ? ` · ${minutesLabel(w.approved + w.pending + w.monthEnd)} covered` : ""}</span>
                  {w.state === "needs-decision" && (
                    <Button size="sm" variant="outline" className="mt-1.5" onClick={() => onDecide(w.kind)}>Decide now</Button>
                  )}
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-danger-700 dark:text-rose-300">
                  {w.deduction > 0 ? deductionLabel(w.deduction) : w.state === "needs-decision" ? <span className="font-normal text-secondary">{deductionLabel(w.wouldDeduct)} if accepted</span> : "—"}
                </span>
              </li>
            ))}
            {today.deductions.map(d => (
              <li key={d.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 text-pretty text-secondary" dir="auto">
                  {d.reason || "Manager deduction"}
                  {d.createdAt && <span className="block text-xs text-muted">Added at {fmtTimeShort(d.createdAt)}</span>}
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-danger-700 dark:text-rose-300">−{d.deductionDays}d</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {today.bonuses.length > 0 && (
        <section aria-labelledby="today-bonuses" className="mt-5">
          <h3 id="today-bonuses" className="text-sm font-semibold text-success-700 dark:text-emerald-300">Bonuses today</h3>
          <ul className="mt-1 divide-y">
            {today.bonuses.map(b => (
              <li key={b.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 text-pretty text-secondary" dir="auto">
                  {b.reason || "Bonus"}
                  {b.createdAt && <span className="block text-xs text-muted">Added at {fmtTimeShort(b.createdAt)}</span>}
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-success-700 dark:text-emerald-300">+{b.deductionDays}d</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-5 flex flex-col items-start gap-1">
        <Button asChild variant="link" className="h-11 px-0">
          <Link href="/requests?tab=excuse"><Clock3 className="h-4 w-4" />Running late? Request an excuse</Link>
        </Button>
        {(record.checkIn || record.checkOut) && (
          <Button variant="link" className="h-11 px-0 text-muted" onClick={() => setConfirmReset(true)}>Reset today&apos;s record (demo)</Button>
        )}
      </div>
      <ConfirmDialog open={confirmReset} onOpenChange={setConfirmReset} title="Reset today's record?"
        description="Today's check-in and check-out on this device are removed. This is for trying the demo; it cannot be undone."
        confirmLabel="Reset today" cancelLabel="Keep it" onConfirm={onReset} />
    </Section>
  );
}

/** Office name and radius, honestly: an address without a pin is not a check-in location. */
export function OfficeCard({ office, hasOffice, radius, canEditOffice }: { office: OfficeLocation; hasOffice: boolean; radius: number; canEditOffice: boolean }) {
  return (
    <Section title="Office">
      <p className="text-pretty text-sm text-secondary" dir="auto">{office.name || "No office name set"}</p>
      <p className="mt-1 text-sm text-muted">{hasOffice ? `Check in within ${radius} m of the office pin.` : "The office pin is not set yet, so check-in is not possible."}</p>
      <p className="mt-3 text-xs text-muted">
        Schedule and office are set by HR.
        {canEditOffice && <> <Link href={hrTabHref("office-schedule")} className="font-semibold text-link hover:text-link-hover hover:underline">Edit in HR › Office &amp; Schedule</Link></>}
      </p>
    </Section>
  );
}
