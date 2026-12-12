"use client";

import { StatTile } from "@/components/ui/stat-tile";
import { netDaysLabel, type MonthStats, type PayrollTotals } from "@/lib/attendance-view";
import { deductionTableText, loadWorkSchedule } from "@/lib/work-schedule";

const days = (n: number) => `${n} working day${n === 1 ? "" : "s"}`;

/** Deductions / Bonuses / Net (the payroll answer) and present / late / absent below. */
export function MonthSummary({ stats, pay, workingDaysSoFar, absenceKnown = true }: { stats: MonthStats; pay: PayrollTotals; workingDaysSoFar: number; absenceKnown?: boolean }) {
  const deductionSub = [
    pay.managerDeduction > 0 ? `${pay.managerDeduction} d manager` : "",
    pay.delayDeduction > 0 ? `${+pay.delayDeduction.toFixed(2)} d late arrival` : "",
  ].filter(Boolean).join(" + ") || "None this month";
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile label="Deductions" tone={pay.deduction > 0 ? "danger" : "default"} value={pay.deduction > 0 ? `−${pay.deduction}d` : "0"} sub={deductionSub} />
        <StatTile label="Bonuses" tone={pay.bonus > 0 ? "success" : "default"} value={pay.bonus > 0 ? `+${pay.bonus}d` : "0"} sub={pay.bonus > 0 ? "From managers this month" : "None this month"} />
        <StatTile label="Net balance" tone={pay.net > 0 ? "danger" : pay.net < 0 ? "success" : "default"} value={netDaysLabel(pay.net)}
          sub={pay.net > 0 ? "Days taken off pay" : pay.net < 0 ? "Days added to pay" : pay.deduction > 0 ? "Bonuses cancel the deductions" : "No adjustments"} />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {/* With no check-in on this device the counts below prove nothing: "—", not 0. */}
        <StatTile label="Present" value={absenceKnown ? stats.present - stats.presentOnDaysOff : "—"}
          sub={absenceKnown ? `of ${days(workingDaysSoFar)} so far${stats.presentOnDaysOff > 0 ? ` · +${stats.presentOnDaysOff} on a day off` : ""}` : "No check-ins on this device"} />
        <StatTile label="Late" value={absenceKnown ? stats.late : "—"} sub={!absenceKnown ? "No check-ins on this device" : stats.late > 0 ? `${Math.round(stats.lateMinTotal / stats.late)} min on average` : "No late arrivals"} />
        <StatTile label="Absent" value={absenceKnown ? stats.absent : "—"} sub={absenceKnown ? "Past working days with no check-in" : "No check-ins on this device to compare"} />
        <StatTile label="Hours" value={absenceKnown ? stats.hoursTotal.toFixed(1) : "—"} sub={absenceKnown ? "Between check-in and check-out" : "No check-ins on this device"} />
      </div>
      <p className="text-xs text-muted">1 d is one day&apos;s pay. Late arrival or early leave that no excuse covers: {deductionTableText(loadWorkSchedule().deductionRules)}.</p>
    </div>
  );
}
