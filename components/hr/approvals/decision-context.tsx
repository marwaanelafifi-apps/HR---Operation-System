"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CalendarRange, Clock3 } from "lucide-react";
import { loadEmployees } from "@/lib/employees-store";
import { LEAVE_TYPE_INFO, annualLeaveEntitlement, leaveDaysUsed, type VacationRequest } from "@/lib/hr-requests-store";
import { excuseHoursLeftIn } from "@/lib/requests-store";
import { fmtMonthYear } from "@/lib/format";
import { leaveBalanceAround, overlapSummary, overlappingLeave } from "@/lib/leave-rules";
import type { HRRequestItem } from "@/lib/hr-request-items";
import { cn } from "@/lib/utils";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Leave of the same person that overlaps this one (approved or waiting). Empty for other kinds. */
export function overlapsFor(item: HRRequestItem, vacations: readonly VacationRequest[]): VacationRequest[] {
  return item.kind === "leave" ? overlappingLeave(item.data, vacations) : [];
}

/**
 * What HR needs while deciding a waiting request (HR › Approvals sheet): the person's balance
 * before and after approving, and any leave of theirs on the same days.
 */
export function DecisionContext({ item, vacations }: { item: HRRequestItem; vacations: readonly VacationRequest[] }) {
  const [text, setText] = useState<{ line: string; sub: string; over: boolean } | null>(null);

  useEffect(() => {
    if (item.kind === "leave") {
      const v = item.data;
      const fromBalance = LEAVE_TYPE_INFO.find(t => t.key === v.leaveType)?.fromBalance ?? true;
      if (!fromBalance) { setText(null); return; }
      const emp = loadEmployees().find(e => e.id === v.employeeId);
      const year = Number(v.fromDate.slice(0, 4));
      const others = vacations.filter(x => x.id !== v.id);
      const b = leaveBalanceAround(annualLeaveEntitlement(emp?.joined ?? "", emp?.birthDate), leaveDaysUsed(others, v.employeeId, year), v.days);
      setText({
        line: `${plural(Math.max(b.before, 0), "day")} of ${b.entitlement} left in ${year}`,
        sub: b.over
          ? `This request needs ${plural(v.days, "day")}: approving it goes ${plural(-b.after, "day")} over the balance.`
          : `After approving: ${plural(b.after, "day")} left.`,
        over: b.over,
      });
    } else if (item.kind === "excuse") {
      const e = item.data;
      // The balance of the request's own month, not this month's.
      const month = e.date.slice(0, 7);
      const left = excuseHoursLeftIn({ employeeId: e.employeeId ?? "", employeeName: e.employeeName }, month);
      const needs = e.hoursUsed ?? 1;
      setText({ line: `${plural(left, "hour")} of excuse time left in ${fmtMonthYear(month)}`, sub: `This request: ${plural(needs, "hour")}.`, over: needs > left });
    } else setText(null);
  }, [item, vacations]);

  if (item.data.status !== "pending") return null;
  const overlaps = overlapsFor(item, vacations);
  if (!text && overlaps.length === 0) return null;
  const Icon = item.kind === "excuse" ? Clock3 : CalendarRange;

  return (
    <section aria-label="Before you decide" className="space-y-2 border-b border-border p-5">
      {text && (
        <div className={cn("flex items-start gap-2 rounded-md border px-3 py-2 text-sm",
          text.over ? "border-amber-200 bg-warning-50 text-warning-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200" : "border-border bg-brand-25 text-secondary dark:bg-slate-800")}>
          {text.over ? <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> : <Icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted" />}
          <p><span className="font-semibold tabular-nums text-primary dark:text-inherit">{text.line}</span><br />{text.sub}</p>
        </div>
      )}
      {overlaps.length > 0 && (
        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-warning-50 px-3 py-2 text-sm text-warning-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Overlaps with their other leave</p>
            <ul className="mt-0.5">{overlapSummary(overlaps).map(s => <li key={s}>{s}</li>)}</ul>
          </div>
        </div>
      )}
    </section>
  );
}
