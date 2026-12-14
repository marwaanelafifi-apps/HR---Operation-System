"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Lock, LockOpen, Undo2 } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MonthNav, monthTitle } from "@/components/attendance/month-nav";
import { ATTENDANCE_CHANGED, loadPersonMonth } from "@/lib/attendance-store";
import { monthCalendar, monthStats } from "@/lib/attendance-view";
import { excuseMinutesLeft, minutesLabel, monthEndPlan, monthEndPreview, type MonthEndPlan } from "@/lib/excuse-payroll";
import { closeChecks } from "@/lib/finance-view";
import { fmtDateGB, fmtEGPFull } from "@/lib/format";
import { loadEmployees } from "@/lib/employees-store";
import { hasPermission } from "@/lib/permissions-store";
import {
  activeAllocations, applyMonthEnd, applyMonthEndForAll, closePayroll, isPayrollClosed, loadMonthEndRuns, loadPayrollMonths,
  onPayrollChanged, reopenPayroll, undoMonthEnd, type MonthEndRun,
} from "@/lib/payroll-store";
import { excusesOf, onRequestsChanged } from "@/lib/requests-store";
import { deductionLabel, getHolidayName, loadWorkSchedule, offDaysInMonth } from "@/lib/work-schedule";

type Row = {
  id: string; name: string; role: string; salary: number | null;
  plan: MonthEndPlan; pendingDays: number; runs: MonthEndRun[];
};

const ym = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, "0")}`;
const daysText = (d: number) => (d ? deductionLabel(d) : "None");

/**
 * Finance › Month end (rules of 2026-12-12, sections 5 and 6): per person, unused excuse time and the late /
 * early deductions it can cancel (oldest first, never more than is left; a partly covered day is re-run
 * through the table), with a preview before every apply, undo until close, and Close payroll. `readOnly`:
 * the HR view (summary only).
 */
export function MonthEndSection({ readOnly = false }: { readOnly?: boolean }) {
  const me = useIdentity();
  const actor = { employeeId: me.employeeId, employeeName: me.employeeName };
  const canApply = !readOnly && hasPermission(me.employeeRole, "payroll_manage");
  const canClose = !readOnly && hasPermission(me.employeeRole, "payroll_close");
  const canReopen = !readOnly && hasPermission(me.employeeRole, "payroll_reopen");
  const [view, setView] = useState(() => { const n = new Date(); return { year: n.getFullYear(), month: n.getMonth() }; });
  const [rows, setRows] = useState<Row[] | null>(null);
  const [closed, setClosed] = useState(false);
  const [closedBy, setClosedBy] = useState<string>("");
  const [ask, setAsk] = useState<{ kind: "one"; row: Row } | { kind: "all" } | { kind: "close" } | { kind: "reopen" } | { kind: "undo"; run: MonthEndRun } | null>(null);
  const [done, setDone] = useState("");
  const { year, month } = view;
  const monthKey = ym(year, month);

  const load = useCallback(() => {
    const schedule = loadWorkSchedule();
    const offDays = offDaysInMonth(year, month, schedule);
    const runs = loadMonthEndRuns().filter(r => r.month === monthKey && !r.undoneAt);
    const list = loadEmployees().filter(e => e.status !== "Inactive").map((e): Row => {
      const owner = { employeeId: e.id, employeeName: e.name };
      const excuses = excusesOf(owner);
      const monthEnd = activeAllocations(e.id);
      const records = loadPersonMonth(e.id, year, month);
      const days = monthCalendar(year, month, records, offDays, ds => getHolidayName(ds, schedule), schedule, [], undefined, false, { excuses, monthEnd });
      const candidates = days.flatMap(c => c.pay.windows.filter(w => w.deduction > 0).map(w => ({ date: c.ds, kind: w.kind, uncovered: w.uncovered, deduction: w.deduction })));
      const left = excuseMinutesLeft(excuses, monthKey, monthEnd.filter(a => a.date.startsWith(monthKey)).reduce((s, a) => s + a.minutes, 0));
      const stats = monthStats(records, year, month, offDays, schedule, undefined, undefined, { excuses, monthEnd });
      return { id: e.id, name: e.name, role: e.role, salary: e.salary && e.salary > 0 ? e.salary : null, plan: monthEndPlan(candidates, left, schedule), pendingDays: stats.pendingDays, runs: runs.filter(r => r.employeeId === e.id) };
    }).sort((a, b) => b.plan.before - a.plan.before || a.name.localeCompare(b.name));
    setRows(list);
    const pm = loadPayrollMonths().find(m => m.month === monthKey);
    setClosed(isPayrollClosed(monthKey));
    const last = pm?.history.at(-1);
    setClosedBy(last ? `${last.action === "closed" ? "Closed" : "Reopened"} by ${last.byName} on ${fmtDateGB(last.at)}` : "");
  }, [year, month, monthKey]);

  useEffect(() => {
    load();
    window.addEventListener(ATTENDANCE_CHANGED, load);
    const offs = [onPayrollChanged(load), onRequestsChanged(load)];
    return () => { window.removeEventListener(ATTENDANCE_CHANGED, load); offs.forEach(f => f()); };
  }, [load]);

  const applicable = useMemo(() => (rows ?? []).filter(r => r.plan.appliedMinutes > 0), [rows]);
  const checks = useMemo(() => closeChecks(rows ?? []), [rows]);

  if (!rows) return <div className="space-y-3"><Skeleton className="h-11 w-72" /><Skeleton className="h-64 w-full" /></div>;

  function confirm() {
    if (!ask) return;
    if (ask.kind === "one") {
      const r = applyMonthEnd({ employeeId: ask.row.id, employeeName: ask.row.name, month: monthKey, allocations: ask.row.plan.allocations }, actor);
      setDone(r ? `Applied ${minutesLabel(r.minutes)} for ${ask.row.name}.` : "Nothing was applied: the month is closed or nothing is left to cover.");
    } else if (ask.kind === "all") {
      const runs = applyMonthEndForAll(applicable.map(r => ({ employeeId: r.id, employeeName: r.name, month: monthKey, allocations: r.plan.allocations })), actor);
      setDone(`Applied unused excuse time for ${runs.length} ${runs.length === 1 ? "person" : "people"}.`);
    } else if (ask.kind === "undo") {
      setDone(undoMonthEnd(ask.run.id, actor) ? `Undid ${minutesLabel(ask.run.minutes)} for ${ask.run.employeeName}.` : "Could not undo: the month is closed.");
    } else if (ask.kind === "close") {
      closePayroll(monthKey, actor);
      setDone(`${monthTitle(year, month)} payroll is closed.`);
    } else if (ask.kind === "reopen") {
      reopenPayroll(monthKey, actor);
      setDone(`${monthTitle(year, month)} payroll is open again.`);
    }
    setAsk(null);
  }

  const applyButton = (r: Row) => canApply && !closed && r.plan.appliedMinutes > 0 && (
    <Button size="sm" variant="outline" onClick={() => setAsk({ kind: "one", row: r })}>Apply</Button>
  );
  const undoButtons = (r: Row) => canApply && !closed && r.runs.map(run => (
    <Button key={run.id} size="sm" variant="ghost" onClick={() => setAsk({ kind: "undo", run })}><Undo2 className="h-4 w-4" aria-hidden />Undo {minutesLabel(run.minutes)}</Button>
  ));
  const salaryCell = (r: Row) => r.salary !== null ? <span className="tabular-nums">{fmtEGPFull(r.salary)}</span> : <StatusPill status="Not set by HR" tone="warning" />;
  const resultText = (r: Row) => r.plan.before === 0 ? "No deductions" : r.plan.appliedMinutes > 0 ? `${daysText(r.plan.before)} → ${daysText(r.plan.after)}` : daysText(r.plan.before);
  const appliedText = (r: Row) => r.runs.length ? `${minutesLabel(r.runs.reduce((s, x) => s + x.minutes, 0))} applied` : "";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <MonthNav year={year} month={month} onChange={v => { setView(v); setDone(""); }} />
          <StatusPill status={closed ? "Payroll closed" : "Payroll open"} tone={closed ? "neutral" : "success"} />
          {closedBy && <span className="text-xs text-muted">{closedBy}</span>}
        </div>
        {!readOnly && (
          <div className="flex flex-col gap-2 sm:flex-row">
            {canApply && !closed && <Button variant="outline" className="h-11" disabled={!applicable.length} onClick={() => setAsk({ kind: "all" })}>Apply for all ({applicable.length})</Button>}
            {canClose && !closed && <Button className="h-11" onClick={() => setAsk({ kind: "close" })}><Lock className="h-4 w-4" aria-hidden />Close payroll</Button>}
            {canReopen && closed && <Button variant="outline" className="h-11" onClick={() => setAsk({ kind: "reopen" })}><LockOpen className="h-4 w-4" aria-hidden />Reopen</Button>}
          </div>
        )}
      </div>
      <p role="status" className="text-sm text-success-700 dark:text-emerald-300">{done}</p>
      {!readOnly && checks.length > 0 && !closed && (
        <ul className="space-y-1 rounded-md border border-amber-200 bg-warning-50 p-4 text-sm text-warning-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {checks.map(c => <li key={c}>{c}</li>)}
        </ul>
      )}

      <Section title={`${monthTitle(year, month)} · unused excuse time and deductions`}
        description={readOnly ? "Read-only summary. Finance applies unused time and closes payroll in Finance › Month end." : "Unused excuse time cancels late and early deductions, oldest first, never more than the person has left. A partly covered day is re-run through the late rules."}>
        {rows.length === 0 ? <EmptyState title="No active employees" description="Add employees in HR › Employees." /> : (
          <>
            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    {!readOnly && <TableHead>Monthly salary</TableHead>}
                    <TableHead className="text-right">Unused time</TableHead>
                    <TableHead className="text-right">Late / early not covered</TableHead>
                    <TableHead>Deduction</TableHead>
                    <TableHead>Waiting</TableHead>
                    {!readOnly && <TableHead><span className="sr-only">Actions</span></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map(r => (
                    <TableRow key={r.id}>
                      <TableCell><span className="font-medium text-primary"><bdi>{r.name}</bdi></span><span className="block text-xs text-muted">{r.role}</span></TableCell>
                      {!readOnly && <TableCell>{salaryCell(r)}</TableCell>}
                      <TableCell className="text-right tabular-nums">{minutesLabel(r.plan.minutesLeft)}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.plan.deductedMinutes ? minutesLabel(r.plan.deductedMinutes) : "—"}</TableCell>
                      <TableCell className="tabular-nums">{resultText(r)}<span className="block text-xs text-muted">{appliedText(r)}</span></TableCell>
                      <TableCell className="tabular-nums">{r.pendingDays ? `${r.pendingDays} day${r.pendingDays === 1 ? "" : "s"}` : "—"}</TableCell>
                      {!readOnly && <TableCell><div className="flex flex-wrap justify-end gap-1">{applyButton(r)}{undoButtons(r)}</div></TableCell>}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="space-y-3 lg:hidden">
              {rows.map(r => (
                <li key={r.id} className="rounded-lg border bg-surface-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0"><span className="block font-medium text-primary"><bdi>{r.name}</bdi></span><span className="block text-xs text-muted">{r.role}</span></p>
                    {!readOnly && <div className="shrink-0">{salaryCell(r)}</div>}
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <div><dt className="text-xs text-muted">Unused time</dt><dd className="tabular-nums text-primary">{minutesLabel(r.plan.minutesLeft)}</dd></div>
                    <div><dt className="text-xs text-muted">Not covered</dt><dd className="tabular-nums text-primary">{r.plan.deductedMinutes ? minutesLabel(r.plan.deductedMinutes) : "—"}</dd></div>
                    <div><dt className="text-xs text-muted">Deduction</dt><dd className="tabular-nums text-primary">{resultText(r)}</dd></div>
                    <div><dt className="text-xs text-muted">Waiting</dt><dd className="tabular-nums text-primary">{r.pendingDays || "—"}</dd></div>
                  </dl>
                  {appliedText(r) && <p className="mt-2 text-xs text-muted">{appliedText(r)}</p>}
                  {!readOnly && <div className="mt-3 flex flex-wrap gap-2">{applyButton(r)}{undoButtons(r)}</div>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>

      <Dialog open={ask?.kind === "one" || ask?.kind === "all"} onOpenChange={o => { if (!o) setAsk(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{ask?.kind === "all" ? "Apply unused time for everyone?" : "Apply unused time?"}</DialogTitle>
            <DialogDescription>Check the result before you confirm. You can undo until {monthTitle(year, month)} payroll is closed; the employee is notified.</DialogDescription>
          </DialogHeader>
          <ul className="max-h-72 space-y-2 overflow-y-auto text-sm">
            {(ask?.kind === "one" ? [ask.row] : ask?.kind === "all" ? applicable : []).map(r => (
              <li key={r.id} className="rounded-md border p-3">
                <p className="text-primary">{monthEndPreview(r.name, r.plan)}</p>
                <p className="mt-0.5 text-xs text-secondary">Deduction {daysText(r.plan.before)} → {daysText(r.plan.after)}</p>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAsk(null)}>Cancel</Button>
            <Button onClick={confirm}>Apply</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={ask?.kind === "undo"} onOpenChange={o => { if (!o) setAsk(null); }}
        title="Undo this month-end apply?" variant="danger" confirmLabel="Undo"
        description={ask?.kind === "undo" ? `${ask.run.employeeName}'s ${minutesLabel(ask.run.minutes)} go back to unused time and the deductions return.` : undefined}
        onConfirm={confirm} />
      <ConfirmDialog open={ask?.kind === "close"} onOpenChange={o => { if (!o) setAsk(null); }}
        title={`Close ${monthTitle(year, month)} payroll?`} variant="danger" confirmLabel="Close payroll"
        description={`After closing, no excuse, approval, same-day choice, month-end apply or undo, or manager deduction or bonus for this month can change. Only CEO / Owner can reopen it.${checks.length ? ` Still open: ${checks.join(" ")}` : ""}`}
        onConfirm={confirm} />
      <ConfirmDialog open={ask?.kind === "reopen"} onOpenChange={o => { if (!o) setAsk(null); }}
        title={`Reopen ${monthTitle(year, month)} payroll?`} variant="danger" confirmLabel="Reopen"
        description="Excuses, approvals, month-end applies and manager adjustments for this month can change again. This is recorded in the audit trail."
        onConfirm={confirm} />
    </div>
  );
}
