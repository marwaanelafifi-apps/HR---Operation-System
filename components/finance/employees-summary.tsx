"use client";

import { loadMonthRecords } from "@/lib/attendance-store";
import { monthStats, payrollTotals } from "@/lib/attendance-view";
import { deductionsForEmployeeInMonth } from "@/lib/crm-store";
import type { Employee } from "@/lib/employees-store";
import type { WorkSchedule } from "@/lib/work-schedule";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Props = {
  employees: Employee[];
  viewYear: number;
  viewMonth: number;
  offDays: Set<number>;
  schedule: WorkSchedule | null;
  selectedEmp: string;
  setSelectedEmp: (name: string) => void;
};

/** Present / late / absent / hours / bonus / net balance per employee for the month. */
export function EmployeesSummary({ employees, viewYear, viewMonth, offDays, schedule, selectedEmp, setSelectedEmp }: Props) {
  return (
    <div className="rounded-2xl border border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="border-b border-brand-100 px-6 py-4 dark:border-slate-800">
        <h2 className="text-base font-semibold text-slate-950 dark:text-white">All employees — {MONTH_NAMES[viewMonth]} {viewYear}</h2>
        <p className="text-xs text-slate-500 mt-0.5">Summary per employee for the selected month.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-brand-100 dark:border-slate-800">
              {["Employee", "Role", "Present", "Late", "Absent", "Hours", "Bonus", "Net balance"].map(h => (
                <th key={h} className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-100 dark:divide-slate-800">
            {employees.map(emp => {
              const empRecords = loadMonthRecords(viewYear, viewMonth);
              const s = schedule
                ? monthStats(empRecords, viewYear, viewMonth, offDays, schedule)
                : { present: 0, late: 0, absent: 0, hoursTotal: 0, delayDeductDays: 0 };
              const pay = payrollTotals(deductionsForEmployeeInMonth(emp.id, viewYear, viewMonth), s.delayDeductDays);
              const crmBonusTotal = pay.bonus;
              const netBalance = pay.net;
              const isSelected = emp.name === selectedEmp;
              return (
                <tr key={emp.id}
                  className={`cursor-pointer transition hover:bg-brand-25 dark:hover:bg-slate-800/60 ${isSelected ? "bg-brand-50 dark:bg-brand-800/30" : ""}`}
                  onClick={() => setSelectedEmp(emp.name)}>
                  <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{emp.name}</td>
                  <td className="px-5 py-3 text-slate-500">{emp.role}</td>
                  <td className="px-5 py-3"><span className={`font-semibold ${s.present > 0 ? "text-emerald-600" : "text-slate-400"}`}>{s.present}</span></td>
                  <td className="px-5 py-3"><span className={`font-semibold ${s.late > 0 ? "text-amber-600" : "text-slate-400"}`}>{s.late}</span></td>
                  <td className="px-5 py-3"><span className={`font-semibold ${s.absent > 0 ? "text-rose-600" : "text-slate-400"}`}>{s.absent}</span></td>
                  <td className="px-5 py-3 text-slate-700 dark:text-slate-300">{s.hoursTotal > 0 ? `${s.hoursTotal.toFixed(1)}h` : "—"}</td>
                  <td className="px-5 py-3"><span className={`font-semibold ${crmBonusTotal > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400"}`}>{crmBonusTotal > 0 ? `+${crmBonusTotal}d` : "—"}</span></td>
                  <td className="px-5 py-3"><span className={`font-semibold ${netBalance > 0 ? "text-rose-600" : netBalance < 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400"}`}>{netBalance > 0 ? `−${netBalance}d` : netBalance < 0 ? `+${Math.abs(netBalance)}d` : "—"}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
