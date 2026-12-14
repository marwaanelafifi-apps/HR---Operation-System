"use client";

import type { ReactNode } from "react";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { fmtDateGB, fmtTimeShort, fmtWeekdayDateYear, localDateISO, timeLabel } from "@/lib/format";
import { LEAVE_TYPE_INFO, countDays, type VacationRequest } from "@/lib/hr-requests-store";
import { KIND_LABEL, requestWhen, type HRRequestItem } from "@/lib/hr-request-items";
import { KindPill, RequestStatusPill } from "./request-pills";

const stamp = (iso: string) => `${fmtDateGB(iso)} at ${fmtTimeShort(iso)}`;

/** "3 working days (5 calendar days)"; records from before the recount say "days". */
function leaveDaysLabel(v: VacationRequest): string {
  const s = (n: number) => (n === 1 ? "" : "s");
  if (v.daysBasis !== "working") return `${v.days} day${s(v.days)}`;
  const calendar = v.calendarDays ?? countDays(v.fromDate, v.toDate);
  return `${v.days} working day${s(v.days)}${calendar !== v.days ? ` (${calendar} calendar day${s(calendar)})` : ""}`;
}

function rowsFor(item: HRRequestItem): [string, string | undefined][] {
  const rows: [string, string | undefined][] = [];
  if (item.kind === "leave") {
    const v = item.data;
    const late = v.fromDate < localDateISO(new Date(v.submittedAt));
    rows.push(["Leave type", LEAVE_TYPE_INFO.find(t => t.key === v.leaveType)?.labelEn ?? v.leaveType], ["From", fmtWeekdayDateYear(v.fromDate)], ["To", fmtWeekdayDateYear(v.toDate)],
      ["Days", leaveDaysLabel(v)], ["Reason", v.reason],
      ["Note", late ? "Sent after the leave had started (emergency leave)" : undefined]);
  } else if (item.kind === "excuse") {
    const e = item.data;
    rows.push(["Day", fmtWeekdayDateYear(e.date)], ["Late or early", e.slot === "Morning" ? "Arrive late" : "Leave early"],
      ["Time", e.fromTime ? `${timeLabel(e.fromTime)}${e.toTime ? ` – ${timeLabel(e.toTime)}` : ""}` : undefined],
      ["Hours from balance", String(e.hoursUsed ?? 1)], ["Reason", e.reason],
      ["Note", e.isAutoDeducted ? "Taken automatically for a late arrival" : e.autoApproved ? "Approved automatically (30 minutes or less)" : undefined]);
  } else {
    const l = item.data;
    rows.push(["Letter type", l.letterType], ["Addressed to", l.addressedTo], ["Purpose", l.purpose],
      ["Needed by", l.neededBy ? fmtWeekdayDateYear(l.neededBy) : undefined]);
  }
  rows.push(["Sent", stamp(item.data.submittedAt)]);
  if (item.data.decidedAt) rows.push(["Decided", stamp(item.data.decidedAt)]);
  if (item.data.withdrawnAt) rows.push(["Withdrawn", stamp(item.data.withdrawnAt)]);
  return rows;
}

/** Everything about one request, label above value; `actions` (HR) sit in the footer. */
export function RequestDetailsSheet({ item, onOpenChange, actions, context, showEmployee = true }: {
  item: HRRequestItem | null;
  onOpenChange: (open: boolean) => void;
  actions?: ReactNode;
  /** Shown under the header (HR: balance and overlaps while deciding). */
  context?: ReactNode;
  showEmployee?: boolean;
}) {
  return (
    <Sheet open={item !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-md">
        {item && (
          <>
            <SheetHeader className="border-b border-border p-5 pr-12 text-left">
              <div className="flex flex-wrap items-center gap-2"><KindPill kind={item.kind} /><RequestStatusPill status={item.data.status} /></div>
              <SheetTitle className="mt-2">{showEmployee ? item.data.employeeName : `${KIND_LABEL[item.kind]} request`}</SheetTitle>
              <SheetDescription>{requestWhen(item)}</SheetDescription>
            </SheetHeader>
            {context}
            <dl className="grid flex-1 content-start gap-4 p-5 sm:grid-cols-2">
              {rowsFor(item).filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className={k === "Reason" || k === "Purpose" || k === "Note" ? "sm:col-span-2" : undefined}>
                  <dt className="text-xs font-medium text-muted">{k}</dt>
                  <dd dir="auto" className="mt-0.5 whitespace-pre-wrap text-sm text-primary text-start">{v}</dd>
                </div>
              ))}
              {item.data.decisionNote && (
                <div className="rounded-md border border-border bg-brand-25 p-3 sm:col-span-2 dark:bg-slate-800">
                  <dt className="text-xs font-medium text-muted">HR&apos;s note</dt>
                  <dd className="mt-0.5 text-sm text-primary" dir="auto">{item.data.decisionNote}</dd>
                </div>
              )}
            </dl>
            {actions && <SheetFooter className="gap-2 border-t border-border p-4">{actions}</SheetFooter>}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
