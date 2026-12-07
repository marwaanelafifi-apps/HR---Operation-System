"use client";

import { useMemo } from "react";
import { adjustmentsForEmployeeInMonth, adjustmentsForEmployeeOnDate, adjustmentTotals, getDayPerformance } from "@/lib/crm-store";
import { loadCRMTaskConfig } from "@/lib/crm-task-config";
import { loadDeals } from "@/lib/deals-store";
import { loadLeads } from "@/lib/leads-store";
import { todayISO, isoDate, daysInMonth } from "@/lib/format";
import {
  fmtD, netLabel, netTone, isWeekend, periodMonthsFor,
  useSalesEmployees, liveSalesProgress, fmtEGPCompact, countMeetingsForEmployee,
} from "./helpers";
import { type SummaryPeriod } from "./types";

export function AllMonthView({
  year, month, tick, period, onEmpClick,
}: {
  year: number; month: number; tick: number; period: SummaryPeriod; onEmpClick: (empId: string) => void;
}) {
  const SALES_EMPLOYEES = useSalesEmployees();
  const today = todayISO();
  const cfg = loadCRMTaskConfig();

  const wonLeadsByEmp = useMemo(() => {
    const leads = loadLeads().filter(l => l.status === "Won");
    const map: Record<string, number> = {};
    for (const l of leads) {
      if (l.assignedToId) map[l.assignedToId] = (map[l.assignedToId] ?? 0) + 1;
    }
    return map;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  const periodTargetFn = period === "year" ? "year" : period === "month" ? "month" : period;
  const salesProgress = useMemo(
    () => liveSalesProgress(loadDeals(), periodTargetFn, year, month),
    [year, month, periodTargetFn],
  );
  const dealsList = useMemo(() => loadDeals(), [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => SALES_EMPLOYEES.map(emp => {
    const months = periodMonthsFor(period, month);
    let reqTotal = 0, meetingsDone = 0, knowledgeTotal = 0, tasksDone = 0, tasksTotal = 0, callsTotal = 0;
    let workdays = 0;
    const adjAcc = { deduction: 0, bonus: 0, net: 0 };
    for (const m of months) {
      const d_im = daysInMonth(year, m);
      for (let d = 1; d <= d_im; d++) {
        const date = isoDate(year, m, d);
        if (date > today || isWeekend(year, m, d)) continue;
        workdays++;
        const perf = getDayPerformance(emp.id, date, (dt) => countMeetingsForEmployee(emp.name, dt), cfg.requestsTarget, cfg.meetingsTarget, cfg.knowledgeTarget);
        reqTotal += perf.requestsCount;
        if (perf.meetingsDone) meetingsDone++;
        knowledgeTotal += perf.knowledgeCount;
        callsTotal += perf.callsCount;
        if (perf.adsTaskDone) tasksDone++;
        if (perf.knowledgeTaskDone) tasksDone++;
        if (perf.callsTaskDone) tasksDone++;
        if (perf.rotationTaskDone) tasksDone++;
        tasksTotal += 4;
      }
      const t = adjustmentTotals(adjustmentsForEmployeeInMonth(emp.id, `${year}-${String(m + 1).padStart(2, "0")}`));
      adjAcc.deduction += t.deduction;
      adjAcc.bonus += t.bonus;
      adjAcc.net += t.net;
    }
    const reqTarget = workdays * cfg.requestsTarget;
    const knowledgeTarget = workdays * cfg.knowledgeTarget;
    const wonLeads = wonLeadsByEmp[emp.id] ?? 0;
    const target = salesProgress.find(s => s.employeeId === emp.id);
    const dealsCount = dealsList.reduce((n, dl) => {
      if (dl.dealStatus === "Cancelled") return n;
      if (!dl.parties.some(p => p.role === "Sales" && p.employeeId === emp.id)) return n;
      const iso = dl.contractDate || dl.reservationDate;
      if (!iso) return n;
      const dt = new Date(`${iso}T00:00`);
      if (dt.getFullYear() !== year) return n;
      if (!periodMonthsFor(period, month).includes(dt.getMonth())) return n;
      return n + 1;
    }, 0);
    return { emp, workdays, reqTotal, reqTarget, meetingsDone, knowledgeTotal, knowledgeTarget, tasksDone, tasksTotal, adj: adjAcc, wonLeads, target, dealsCount, callsTotal };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [year, month, today, wonLeadsByEmp, salesProgress, period, dealsList]);

  function pct(a: number, b: number) { return b === 0 ? 0 : Math.round((a / b) * 100); }
  function tone(a: number, b: number) {
    const p = pct(a, b);
    if (p >= 100) return "text-emerald-700 dark:text-emerald-400";
    if (p >= 50) return "text-amber-600 dark:text-amber-400";
    return "text-rose-600 dark:text-rose-400";
  }

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl border border-border">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-border bg-brand-25 dark:bg-slate-800">
                {["Employee", "Tasks", "Projects in Market", "Calls", "Requests", "Meetings", "Deals", "Target", "Deduction", "Bonus", "Net"].map(h => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map(({ emp, reqTotal, reqTarget, meetingsDone, workdays, knowledgeTotal, knowledgeTarget, tasksDone, tasksTotal, adj, target, dealsCount, callsTotal }) => (
                <tr key={emp.id} onClick={() => onEmpClick(emp.id)} className="cursor-pointer transition hover:bg-brand-25 dark:hover:bg-slate-800/50">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-primary">{emp.name}</p>
                    <p className="text-xs text-muted">{emp.role}</p>
                  </td>
                  <td className="px-5 py-3">
                    <span className={`font-semibold tabular-nums ${tone(tasksDone, tasksTotal)}`}>{tasksDone}</span>
                    <span className="text-muted">/{tasksTotal}</span>
                    <p className="text-[11px] text-muted tabular-nums">{pct(tasksDone, tasksTotal)}%</p>
                  </td>
                  <td className="px-5 py-3">
                    <span className={`font-semibold tabular-nums ${tone(knowledgeTotal, knowledgeTarget)}`}>{knowledgeTotal}</span>
                    <span className="text-muted">/{knowledgeTarget}</span>
                  </td>
                  <td className="px-5 py-3">
                    <span className={callsTotal > 0 ? "font-semibold tabular-nums text-primary" : "text-muted"}>{callsTotal > 0 ? callsTotal : "—"}</span>
                  </td>
                  <td className="px-5 py-3">
                    <span className={`font-semibold tabular-nums ${tone(reqTotal, reqTarget)}`}>{reqTotal}</span>
                    <span className="text-muted">/{reqTarget}</span>
                  </td>
                  <td className="px-5 py-3">
                    <span className={`font-semibold tabular-nums ${tone(meetingsDone, workdays)}`}>{meetingsDone}</span>
                    <span className="text-muted">/{workdays} days</span>
                  </td>
                  <td className="px-5 py-3">
                    <span className={dealsCount > 0 ? "font-semibold tabular-nums text-link" : "text-muted"}>{dealsCount > 0 ? dealsCount : "—"}</span>
                  </td>
                  <td className="px-5 py-3">
                    {target ? (
                      <>
                        <span className={`font-semibold tabular-nums ${target.pct >= 100 ? "text-emerald-700 dark:text-emerald-400" : target.pct >= 50 ? "text-amber-600 dark:text-amber-400" : target.value > 0 ? "text-primary" : "text-muted"}`}>
                          {fmtEGPCompact(target.value)}
                        </span>
                        <span className="text-muted">/{fmtEGPCompact(target.target)}</span>
                        <p className="text-[11px] tabular-nums text-muted">{target.pct}%</p>
                      </>
                    ) : <span className="text-muted">—</span>}
                  </td>
                  <td className="px-5 py-3">
                    <span className={adj.deduction > 0 ? "font-semibold tabular-nums text-rose-600 dark:text-rose-400" : "text-muted"}>{adj.deduction > 0 ? fmtD(adj.deduction) : "—"}</span>
                  </td>
                  <td className="px-5 py-3">
                    <span className={adj.bonus > 0 ? "font-semibold tabular-nums text-emerald-700 dark:text-emerald-400" : "text-muted"}>{adj.bonus > 0 ? fmtD(adj.bonus) : "—"}</span>
                  </td>
                  <td className="px-5 py-3">
                    <span className={`font-semibold tabular-nums ${netTone(adj.net)}`}>{netLabel(adj.net)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-border px-5 py-2 text-xs text-muted">Click a row to view that employee&apos;s month in detail.</p>
      </div>
    </div>
  );
}

export function AllDayView({ date, onEmpClick }: { date: string; onEmpClick: (empId: string) => void }) {
  const SALES_EMPLOYEES = useSalesEmployees();
  const cfg = loadCRMTaskConfig();
  const d = new Date(`${date}T00:00`);
  const salesProgress = useMemo(
    () => liveSalesProgress(loadDeals(), "month", d.getFullYear(), d.getMonth()),
    [date], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const dealsList = useMemo(() => loadDeals(), []);

  return (
    <div className="overflow-hidden rounded-2xl border border-border">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] text-sm">
          <thead>
            <tr className="border-b border-border bg-brand-25 dark:bg-slate-800">
              {["Employee", "Tasks", "Projects", "Calls", "Requests", "Meetings", "Deals", "Ads", "Target (MTD)", "Deduction", "Bonus", "Net"].map(h => (
                <th key={h} className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-muted">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {SALES_EMPLOYEES.map(emp => {
              const perf = getDayPerformance(emp.id, date, (dt) => countMeetingsForEmployee(emp.name, dt), cfg.requestsTarget, cfg.meetingsTarget, cfg.knowledgeTarget);
              const adj = adjustmentTotals(adjustmentsForEmployeeOnDate(emp.id, date));
              const target = salesProgress.find(s => s.employeeId === emp.id);
              const tasksDone = (perf.adsTaskDone ? 1 : 0) + (perf.knowledgeTaskDone ? 1 : 0) + (perf.callsTaskDone ? 1 : 0) + (perf.rotationTaskDone ? 1 : 0);
              const dealsCount = dealsList.reduce((n, dl) => {
                if (dl.dealStatus === "Cancelled") return n;
                if (!dl.parties.some(p => p.role === "Sales" && p.employeeId === emp.id)) return n;
                const iso = dl.contractDate || dl.reservationDate;
                return iso === date ? n + 1 : n;
              }, 0);

              function Cell({ done }: { done: boolean }) {
                return (
                  <td className="px-3 py-2.5">
                    {done ? (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">✓</span>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                );
              }

              return (
                <tr key={emp.id} onClick={() => onEmpClick(emp.id)} className="cursor-pointer transition hover:bg-brand-25 dark:hover:bg-slate-800/50">
                  <td className="px-3 py-2.5">
                    <p className="text-sm font-semibold text-primary">{emp.name}</p>
                    <p className="text-[11px] text-muted">{emp.role}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${tasksDone === 4 ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400" : tasksDone > 0 ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400" : "text-muted"}`}>
                      {tasksDone}/4
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={perf.knowledgeCount > 0 ? "font-semibold tabular-nums text-primary" : "text-muted"}>{perf.knowledgeCount > 0 ? perf.knowledgeCount : "—"}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={perf.callsCount > 0 ? "font-semibold tabular-nums text-primary" : "text-muted"}>{perf.callsCount > 0 ? perf.callsCount : "—"}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={perf.requestsCount > 0 ? "font-semibold tabular-nums text-primary" : "text-muted"}>{perf.requestsCount > 0 ? perf.requestsCount : "—"}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={perf.meetingsCount > 0 ? "font-semibold tabular-nums text-primary" : "text-muted"}>{perf.meetingsCount > 0 ? perf.meetingsCount : "—"}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    {dealsCount > 0 ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-bold tabular-nums text-brand-700 dark:bg-brand-800 dark:text-brand-300">{dealsCount}</span>
                    ) : <span className="text-muted">—</span>}
                  </td>
                  <Cell done={perf.adsTaskDone} />
                  <td className="px-3 py-2.5">
                    {target ? (
                      <div>
                        <div className="flex items-baseline gap-0.5 text-xs">
                          <span className={`font-bold tabular-nums ${target.pct >= 100 ? "text-emerald-700 dark:text-emerald-400" : target.pct >= 50 ? "text-amber-600 dark:text-amber-400" : target.value > 0 ? "text-primary" : "text-muted"}`}>
                            {fmtEGPCompact(target.value)}
                          </span>
                          <span className="text-muted">/{fmtEGPCompact(target.target)}</span>
                        </div>
                        <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div className={`h-full rounded-full ${target.pct >= 100 ? "bg-emerald-500" : target.pct >= 50 ? "bg-amber-400" : "bg-slate-300"}`}
                            style={{ width: `${Math.min(100, target.pct)}%` }} />
                        </div>
                      </div>
                    ) : <span className="text-muted">—</span>}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={adj.deduction > 0 ? "font-semibold tabular-nums text-rose-600 dark:text-rose-400" : "text-muted"}>{adj.deduction > 0 ? fmtD(adj.deduction) : "—"}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={adj.bonus > 0 ? "font-semibold tabular-nums text-emerald-700 dark:text-emerald-400" : "text-muted"}>{adj.bonus > 0 ? fmtD(adj.bonus) : "—"}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    {adj.deduction === 0 && adj.bonus === 0
                      ? <span className="text-muted">—</span>
                      : <span className={`font-semibold tabular-nums ${netTone(adj.net)}`}>{netLabel(adj.net)}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-border px-5 py-2 text-xs text-muted">Click a row to view that employee&apos;s day in detail.</p>
    </div>
  );
}
