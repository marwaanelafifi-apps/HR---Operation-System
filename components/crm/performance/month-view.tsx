"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import { CATEGORY_DOT } from "@/lib/category-palette";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { StatTile } from "@/components/ui/stat-tile";
import {
  adjustmentsForEmployeeInMonth, adjustmentTotals, deleteExtraTask,
  getDayPerformance, loadExtraTasks, type CRMAdjustment, type ExtraTask,
} from "@/lib/crm-store";
import { loadCRMTaskConfig } from "@/lib/crm-task-config";
import { loadDeals } from "@/lib/deals-store";
import { todayISO, isoDate, daysInMonth, fmtDateGB, fmtWeekdayDate } from "@/lib/format";
import { type Employee } from "@/lib/employees-store";
import { AdjustmentsPanel } from "./adjustments-panel";
import {
  MONTH_NAMES, fmtD, netLabel, netTone, isWeekend, periodMonthsFor, countMeetingsForEmployee,
} from "./helpers";
import { type SummaryPeriod } from "./types";

function ExtraTasksList({ emp, monthPrefix }: { emp: Employee; monthPrefix?: string }) {
  const extras = loadExtraTasks().filter(t =>
    t.targetEmployeeId === emp.id &&
    (!monthPrefix || t.assignedDate.startsWith(monthPrefix))
  );
  const [toDelete, setToDelete] = useState<ExtraTask | null>(null);

  if (extras.length === 0) return null;

  return (
    <div>
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">Extra Tasks Assigned</h3>
      <div className="space-y-2">
        {extras.map(et => (
          <div key={et.id} className="flex items-start gap-3 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/50">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-amber-800 dark:text-amber-200">{fmtWeekdayDate(et.assignedDate)}</span>
                {et.deductionDays > 0 && <Badge tone="danger">{et.deductionDays}d deduction</Badge>}
                {et.acknowledged && <Badge tone="success">Acknowledged</Badge>}
              </div>
              <p className="mt-0.5 text-sm text-amber-700 dark:text-amber-300"><bdi>{et.note}</bdi></p>
              <p className="mt-0.5 text-xs text-amber-500">By {et.createdBy} · {fmtDateGB(et.createdAt)}</p>
            </div>
            <button onClick={() => setToDelete(et)} aria-label={`Delete extra task, ${fmtWeekdayDate(et.assignedDate)}`} className="mt-0.5 text-amber-400 transition hover:text-rose-500">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => { if (!open) setToDelete(null); }}
        title="Delete this extra task?"
        description={toDelete ? `${fmtWeekdayDate(toDelete.assignedDate)}: ${toDelete.note}. It disappears from ${emp.name}'s Daily Tasks, with any deduction attached to it. This cannot be undone.` : undefined}
        confirmLabel="Delete task"
        onConfirm={() => { if (toDelete) deleteExtraTask(toDelete.id); }}
      />
    </div>
  );
}

export function MonthView({
  emp, year, month, period: summaryPeriod, onDayClick, onAddAdjustment,
}: {
  emp: Employee; year: number; month: number; period: SummaryPeriod;
  onDayClick: (date: string) => void; onAddAdjustment: () => void;
}) {
  const today = todayISO();
  const dim = daysInMonth(year, month);
  const firstDow = new Date(year, month, 1).getDay();
  const cfg = loadCRMTaskConfig();

  const perfByDay = useMemo(() => {
    const result: Record<number, ReturnType<typeof getDayPerformance>> = {};
    for (let d = 1; d <= dim; d++) {
      const date = isoDate(year, month, d);
      if (date > today) continue;
      if (isWeekend(year, month, d)) continue;
      result[d] = getDayPerformance(emp.id, date, (dt) => countMeetingsForEmployee(emp.name, dt), cfg.requestsTarget, cfg.meetingsTarget, cfg.knowledgeTarget);
    }
    return result;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emp, year, month, dim, today]);

  const adjByDay = useMemo(() => {
    const map: Record<string, CRMAdjustment[]> = {};
    for (const a of adjustmentsForEmployeeInMonth(emp.id, `${year}-${String(month + 1).padStart(2, "0")}`)) {
      (map[a.date] ??= []).push(a);
    }
    return map;
  }, [emp, year, month]);

  const summary = useMemo(() => {
    const months = periodMonthsFor(summaryPeriod, month);
    let workdays = 0, reqTotal = 0, meetingsDone = 0, tasksDone = 0, knowledgeTotal = 0, callsTotal = 0;
    const adjAcc = { deduction: 0, bonus: 0, net: 0 };

    for (const m of months) {
      const d_im = daysInMonth(year, m);
      for (let d = 1; d <= d_im; d++) {
        const date = isoDate(year, m, d);
        if (date > today) continue;
        if (isWeekend(year, m, d)) continue;
        workdays++;
        const perf = (m === month)
          ? perfByDay[d]
          : getDayPerformance(emp.id, date, (dt) => countMeetingsForEmployee(emp.name, dt), cfg.requestsTarget, cfg.meetingsTarget, cfg.knowledgeTarget);
        if (!perf) continue;
        reqTotal += perf.requestsCount;
        if (perf.meetingsDone) meetingsDone++;
        knowledgeTotal += perf.knowledgeCount;
        callsTotal += perf.callsCount;
        if (perf.adsTaskDone) tasksDone++;
        if (perf.knowledgeTaskDone) tasksDone++;
        if (perf.callsTaskDone) tasksDone++;
        if (perf.rotationTaskDone) tasksDone++;
      }
      const t = adjustmentTotals(adjustmentsForEmployeeInMonth(emp.id, `${year}-${String(m + 1).padStart(2, "0")}`));
      adjAcc.deduction += t.deduction;
      adjAcc.bonus += t.bonus;
      adjAcc.net += t.net;
    }
    const reqTarget = workdays * cfg.requestsTarget;
    const knowledgeTarget = workdays * cfg.knowledgeTarget;
    const tasksTotal = workdays * 4;

    const dealsCount = loadDeals().reduce((n, dl) => {
      if (dl.dealStatus === "Cancelled") return n;
      if (!dl.parties.some(p => p.role === "Sales" && p.employeeId === emp.id)) return n;
      const iso = dl.contractDate || dl.reservationDate;
      if (!iso) return n;
      const dt = new Date(`${iso}T00:00`);
      if (dt.getFullYear() !== year) return n;
      if (!months.includes(dt.getMonth())) return n;
      return n + 1;
    }, 0);

    return { workdays, reqTotal, reqTarget, meetingsDone, tasksDone, tasksTotal, knowledgeTotal, knowledgeTarget, adj: adjAcc, dealsCount, callsTotal };
  }, [perfByDay, emp, year, month, summaryPeriod, cfg, today]);

  function cellColor(d: number): string {
    if (isWeekend(year, month, d)) return "bg-slate-50 dark:bg-slate-800/40";
    const date = isoDate(year, month, d);
    if (date > today) return "bg-surface-card";
    const perf = perfByDay[d];
    if (!perf) return "bg-surface-card";
    const score = [perf.requestsCount >= perf.requestsTarget, perf.meetingsDone, perf.adsTaskDone, perf.knowledgeTaskDone, perf.callsTaskDone, perf.rotationTaskDone].filter(Boolean).length;
    if (score >= 5) return "bg-emerald-50 dark:bg-emerald-950/40";
    if (score >= 3) return "bg-amber-50 dark:bg-amber-950/30";
    return "bg-rose-50 dark:bg-rose-950/30";
  }

  const DOW_FULL = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const DOW_COMPACT = ["S", "M", "T", "W", "T", "F", "S"];
  const periodLabel = summaryPeriod === "month" ? "this month" : summaryPeriod === "year" ? "this year" : `this ${summaryPeriod}`;

  const statTiles = [
    { label: "Deals", value: `${summary.dealsCount}`, sub: summary.dealsCount === 0 ? "none" : "closed", tone: summary.dealsCount > 0 ? "text-link" : undefined },
    { label: "Meetings done", value: `${summary.meetingsDone}/${summary.workdays}`, sub: "days with ≥1 meeting" },
    { label: "Requests", value: `${summary.reqTotal}/${summary.reqTarget}`, sub: `${summary.workdays} workdays` },
    { label: "Projects in Market", value: `${summary.knowledgeTotal}/${summary.knowledgeTarget}`, sub: `${Math.round((summary.knowledgeTotal / Math.max(1, summary.knowledgeTarget)) * 100)}% of target` },
    { label: "Calls", value: `${summary.callsTotal}`, sub: "calls logged", tone: summary.callsTotal > 0 ? "text-link" : undefined },
    { label: "Tasks completed", value: `${summary.tasksDone}/${summary.tasksTotal}`, sub: `${Math.round((summary.tasksDone / Math.max(1, summary.tasksTotal)) * 100)}% completion` },
    { label: "Total deductions", value: summary.adj.deduction > 0 ? `−${fmtD(summary.adj.deduction)}` : "—", sub: periodLabel, tone: summary.adj.deduction > 0 ? "text-rose-600 dark:text-rose-400" : undefined },
    { label: "Total bonuses", value: summary.adj.bonus > 0 ? `+${fmtD(summary.adj.bonus)}` : "—", sub: periodLabel, tone: summary.adj.bonus > 0 ? "text-emerald-700 dark:text-emerald-400" : undefined },
    { label: "Net balance", value: netLabel(summary.adj.net), sub: "bonuses − deductions", tone: netTone(summary.adj.net) },
  ];

  // Shared cell data builder used by both calendar layouts
  function dayData(d: number) {
    const date = isoDate(year, month, d);
    const isToday = date === today;
    const isFuture = date > today;
    const weekend = isWeekend(year, month, d);
    const perf = perfByDay[d];
    const dayAdj = adjByDay[date] ?? [];
    const hasDeduction = (perf?.deductions.length ?? 0) > 0 || dayAdj.some(a => a.kind === "deduction");
    const hasBonus = dayAdj.some(a => a.kind === "bonus");
    const isClickable = !weekend && !isFuture;
    return { date, isToday, isFuture, weekend, perf, hasDeduction, hasBonus, isClickable };
  }

  return (
    <div className="space-y-6">
      {/* Summary tiles — max 3 columns */}
      <div className="grid gap-3 sm:grid-cols-3">
        {statTiles.map(({ label, value, sub, tone }) => (
          <StatTile
            key={label}
            label={label}
            value={tone ? <span className={tone}>{value}</span> : value}
            sub={sub}
          />
        ))}
      </div>

      {/* ── Mobile calendar: compact 7-col grid, fits 360 px, no horizontal scroll ── */}
      <div className="md:hidden overflow-hidden rounded-2xl border border-border">
        <div className="grid grid-cols-7 border-b border-border">
          {DOW_COMPACT.map((d, i) => (
            <div key={i} className="bg-brand-25 py-1.5 text-center text-[10px] font-semibold text-muted dark:bg-slate-800">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: firstDow }).map((_, i) => (
            <div key={`empty-${i}`} className="min-h-[44px] border-b border-r border-border bg-slate-50 dark:bg-slate-800/20 last:border-r-0" />
          ))}
          {Array.from({ length: dim }).map((_, i) => {
            const d = i + 1;
            const { date, isToday, weekend, perf, hasDeduction, hasBonus, isClickable } = dayData(d);
            const CellTag = isClickable ? "button" : "div";
            return (
              <CellTag
                key={d}
                {...(isClickable ? { type: "button" as const, onClick: () => onDayClick(date) } : {})}
                className={`flex min-h-[44px] flex-col items-center gap-0.5 border-b border-r border-border p-1 last:border-r-0 ${cellColor(d)} ${isClickable ? "cursor-pointer active:opacity-70" : ""}`}
              >
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold ${isToday ? "bg-brand-700 text-white" : weekend ? "text-muted" : "text-primary"}`}>{d}</span>
                {!weekend && perf && (
                  <div className="flex flex-wrap justify-center gap-0.5">
                    {perf.requestsCount > 0 && <span className="h-1 w-1 rounded-full bg-emerald-500" />}
                    {perf.meetingsDone && <span className="h-1 w-1 rounded-full bg-blue-500" />}
                    {perf.knowledgeTaskDone && <span className="h-1 w-1 rounded-full bg-amber-500" />}
                    {perf.adsTaskDone && <span className={`h-1 w-1 rounded-full ${CATEGORY_DOT.orange}`} />}
                    {perf.callsTaskDone && <span className="h-1 w-1 rounded-full bg-sky-500" />}
                    {hasDeduction && <span className="h-1 w-1 rounded-full bg-rose-500" />}
                    {hasBonus && <span className="h-1 w-1 rounded-full bg-emerald-600" />}
                  </div>
                )}
              </CellTag>
            );
          })}
        </div>
      </div>

      {/* ── Desktop calendar: detailed grid, hidden on mobile ── */}
      <div className="hidden md:block overflow-hidden rounded-2xl border border-border">
        <div className="grid grid-cols-7 border-b border-border">
          {DOW_FULL.map(d => (
            <div key={d} className="border-r border-border bg-brand-25 py-2 text-center text-xs font-semibold text-muted last:border-r-0 dark:bg-slate-800">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: firstDow }).map((_, i) => (
            <div key={`empty-${i}`} className="min-h-[72px] border-b border-r border-border bg-slate-50 dark:bg-slate-800/20 last:border-r-0" />
          ))}
          {Array.from({ length: dim }).map((_, i) => {
            const d = i + 1;
            const { date, isToday, isFuture, weekend, perf, hasDeduction, hasBonus, isClickable } = dayData(d);
            const CellTag = isClickable ? "button" : "div";
            return (
              <CellTag
                key={d}
                {...(isClickable ? { type: "button" as const, onClick: () => onDayClick(date) } : {})}
                className={`relative min-h-[80px] w-full border-b border-r border-border p-2 text-left last:border-r-0 ${cellColor(d)} ${isClickable ? "cursor-pointer hover:ring-2 hover:ring-inset hover:ring-brand-700/30 dark:hover:ring-brand-600/40" : ""}`}
              >
                <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${isToday ? "bg-brand-700 text-white" : weekend ? "text-muted" : "text-primary"}`}>{d}</span>
                {!weekend && !isFuture && perf && (
                  <>
                    <div className="mt-1 space-y-0.5">
                      <div className="flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        <span className={`text-[10px] font-semibold leading-none ${perf.requestsCount >= perf.requestsTarget ? "text-emerald-700 dark:text-emerald-400" : perf.requestsCount > 0 ? "text-amber-600 dark:text-amber-400" : "text-muted"}`}>
                          {perf.requestsCount}/{perf.requestsTarget}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                        <span className={`text-[10px] font-semibold leading-none ${perf.meetingsDone ? "text-blue-700 dark:text-blue-400" : perf.meetingsCount > 0 ? "text-amber-600 dark:text-amber-400" : "text-muted"}`}>
                          {perf.meetingsCount}/1
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span title="Projects in Market" className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                        <span className={`text-[10px] font-semibold leading-none ${perf.knowledgeTaskDone ? "text-amber-700 dark:text-amber-400" : perf.knowledgeCount > 0 ? "text-amber-600 dark:text-amber-400" : "text-muted"}`}>
                          {perf.knowledgeCount}/{perf.knowledgeTarget}
                        </span>
                      </div>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-0.5">
                      {perf.adsTaskDone && <span title="Ads" className={`h-1.5 w-1.5 rounded-full ${CATEGORY_DOT.orange}`} />}
                      {perf.callsTaskDone && <span title="Calls" className="h-1.5 w-1.5 rounded-full bg-sky-500" />}
                      {perf.rotationTaskDone && <span title="Rotation" className="h-1.5 w-1.5 rounded-full bg-teal-500" />}
                      {hasDeduction && <span title="Deduction" className="h-1.5 w-1.5 rounded-full bg-rose-500" />}
                      {hasBonus && <span title="Bonus" className="h-1.5 w-1.5 rounded-full bg-emerald-600" />}
                    </div>
                  </>
                )}
              </CellTag>
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-muted">
        {[
          { color: "bg-emerald-500", label: "Requests" },
          { color: "bg-blue-500", label: "Meetings" },
          { color: "bg-amber-500", label: "Projects in Market" },
          { color: CATEGORY_DOT.orange, label: "Ads ✓" },
          { color: "bg-sky-500", label: "Calls ✓" },
          { color: "bg-teal-500", label: "Rotation ✓" },
          { color: "bg-rose-500", label: "Deduction" },
          { color: "bg-emerald-600", label: "Bonus" },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${color}`} />
            {label}
          </div>
        ))}
      </div>

      <AdjustmentsPanel
        items={adjustmentsForEmployeeInMonth(emp.id, `${year}-${String(month + 1).padStart(2, "0")}`).sort((a, b) => a.date.localeCompare(b.date))}
        title={`Deductions & Bonuses — ${MONTH_NAMES[month]} ${year}`}
        onAdd={onAddAdjustment}
        emptyHint="Nothing recorded this month."
      />

      <ExtraTasksList emp={emp} monthPrefix={`${year}-${String(month + 1).padStart(2, "0")}`} />
    </div>
  );
}
