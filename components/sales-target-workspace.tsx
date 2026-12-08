"use client";

import { useEffect, useMemo, useState } from "react";
import { BarChart3, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToolbarFilter } from "@/components/ui/toolbar";
import { FilterButtons } from "@/components/meetings/filter-buttons";
import { loadDeals, onDealsChanged, salesProgressForPeriod, getSalesEmployees } from "@/lib/deals-store";
import { fmtEGPFull } from "@/lib/format";
import {
  dealsInPeriod, MONTH_NAMES, periodTitle, progressTone, quarterOf, rankByAchievement, teamTotals,
  totalsOf, TARGET_PERIODS, type TargetPeriod, type TargetTotals,
} from "@/lib/sales-targets";

const BAR = { success: "bg-success-500", brand: "bg-brand-700 dark:bg-brand-400", warning: "bg-warning-500", danger: "bg-danger-500" };
const PCT = {
  success: "text-success-700 dark:text-emerald-300",
  brand: "text-brand-700 dark:text-brand-300",
  warning: "text-warning-700 dark:text-amber-300",
  danger: "text-danger-700 dark:text-rose-300",
};

function ProgressBar({ pct, label, thick }: { pct: number; label: string; thick?: boolean }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, pct)} aria-valuetext={`${pct}% of target`}
      className={cn("w-full overflow-hidden rounded-full bg-brand-50 dark:bg-slate-700", thick ? "h-3" : "h-2")}>
      <div className={cn("h-full rounded-full transition-[width] duration-slow", BAR[progressTone(pct)])} style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  );
}

function Pct({ pct, className }: { pct: number; className?: string }) {
  return <span className={cn("font-semibold tabular-nums", PCT[progressTone(pct)], className)}>{pct}%</span>;
}

/** "12,500,000 EGP left" or "+2,000,000 EGP above". */
function Remaining({ t }: { t: TargetTotals }) {
  return t.above > 0
    ? <span className="font-medium tabular-nums text-success-700 dark:text-emerald-300">+{fmtEGPFull(t.above)} above</span>
    : <span className="tabular-nums text-primary">{fmtEGPFull(t.remaining)}</span>;
}

function Figures({ t, className }: { t: TargetTotals; className?: string }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-2 text-sm", className)}>
      {([["Achieved", <span key="a" className="font-semibold tabular-nums text-primary">{fmtEGPFull(t.achieved)}</span>],
        ["Target", <span key="t" className="tabular-nums text-primary">{fmtEGPFull(t.target)}</span>],
        ["Remaining", <Remaining key="r" t={t} />]] as const).map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-3 sm:block">
          <dt className="text-muted">{k}</dt>
          <dd className="sm:mt-0.5">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Sales Targets: team and per-salesperson volume against target for a month, quarter or year. */
export function SalesTargetWorkspace({ embedded = false }: { embedded?: boolean } = {}) {
  const [now] = useState(() => new Date());
  const [deals, setDeals] = useState(() => loadDeals());
  const [period, setPeriod] = useState<TargetPeriod>(() => quarterOf(now.getMonth()));
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [personId, setPersonId] = useState("all");
  const [salesPeople] = useState(getSalesEmployees);

  useEffect(() => onDealsChanged(() => setDeals(loadDeals())), []);

  const rows = useMemo(
    () => salesProgressForPeriod(deals, period, year, month, salesPeople),
    [deals, period, year, month, salesPeople],
  );
  const team = teamTotals(rows);
  const ranked = useMemo(() => rankByAchievement(rows), [rows]);
  const dealCount = useMemo(() => dealsInPeriod(deals, period, year, month).length, [deals, period, year, month]);
  const title = periodTitle(period, year, month);
  const person = personId === "all" ? null : ranked.find(r => r.employeeId === personId) ?? null;
  const visible = person ? [person] : ranked;

  // One salesperson, a quarter or a year: show how it splits into months or quarters.
  const breakdown = useMemo(() => {
    if (!person || period === "month") return null;
    const parts = period === "year"
      ? (["Q1", "Q2", "Q3", "Q4"] as const).map(q => ({ label: q, p: q, m: 0 }))
      : [0, 1, 2].map(i => { const m = (Number(period.slice(1)) - 1) * 3 + i; return { label: MONTH_NAMES[m], p: "month" as const, m }; });
    return parts.map(({ label, p, m }) => {
      const r = salesProgressForPeriod(deals, p, year, m, salesPeople).find(x => x.employeeId === person.employeeId);
      return { label, t: totalsOf(r?.value ?? 0, r?.target ?? 0) };
    });
  }, [person, period, year, deals, salesPeople]);

  const personOptions = [{ value: "all", label: "All salespeople" }, ...salesPeople.map(e => ({ value: e.id, label: e.name }))];

  return (
    <div className="space-y-5 pb-8">
      {!embedded && <PageHeader title="Sales Targets" description="Team and individual sales volume against target." />}

      {/* Period picker */}
      <div className="flex flex-wrap items-center gap-2">
        <FilterButtons label="Period" options={TARGET_PERIODS} value={period} onChange={setPeriod} />
        {period === "month" && (
          <ToolbarFilter value={String(month)} onChange={v => setMonth(Number(v))}
            options={MONTH_NAMES.map((m, i) => ({ value: String(i), label: m }))} />
        )}
        <div className="flex items-center rounded-md border border-border bg-surface-card" role="group" aria-label="Year">
          <Button variant="ghost" size="sm" className="h-9 w-9 p-0" aria-label="Previous year" onClick={() => setYear(y => y - 1)}>
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </Button>
          <span className="min-w-[3.5rem] text-center text-sm font-semibold tabular-nums text-primary" aria-live="polite">{year}</span>
          <Button variant="ghost" size="sm" className="h-9 w-9 p-0" aria-label="Next year" onClick={() => setYear(y => y + 1)}>
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>
        <ToolbarFilter value={personId} onChange={setPersonId} options={personOptions} />
      </div>

      {/* Team total vs target */}
      <section aria-labelledby="team-total" className="rounded-xl border border-border bg-surface-card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="team-total" className="text-base font-semibold text-primary">Team · {title}</h2>
          <Pct pct={team.pct} className="text-2xl" />
        </div>
        <div className="mt-3"><ProgressBar pct={team.pct} thick label={`Team progress, ${title}`} /></div>
        <Figures t={team} className="mt-4 sm:grid-cols-3" />
        <p className="mt-4 text-xs text-muted">
          {salesPeople.length} salespeople × {fmtEGPFull(rows[0]?.target ?? 0)} each. Counts Reservation, Contract and Paid deals by contract date,
          else reservation date. Cancelled and pending-approval deals don&apos;t count.
        </p>
      </section>

      {/* Per salesperson */}
      {dealCount === 0 ? (
        <div className="rounded-xl border border-border bg-surface-card">
          <EmptyState
            icon={<BarChart3 className="h-6 w-6" aria-hidden />}
            title={`No deals in ${title}`}
            description="Reservation, Contract and Paid deals dated in this period appear here, ranked by % of target."
          />
        </div>
      ) : (
        <section aria-label="Salespeople">
          <div className="hidden overflow-hidden rounded-xl border border-border bg-surface-card lg:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-12">#</TableHead>
                  <TableHead>Salesperson</TableHead>
                  <TableHead className="w-[30%]">Progress</TableHead>
                  <TableHead className="text-right">Achieved</TableHead>
                  <TableHead className="text-right">Target</TableHead>
                  <TableHead className="text-right">Remaining</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map(r => (
                  <TableRow key={r.employeeId}>
                    <TableCell className="tabular-nums text-muted">{r.achieved > 0 ? r.rank : <span aria-label="Not ranked yet">—</span>}</TableCell>
                    <TableCell className="font-medium text-primary">{r.employeeName}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <ProgressBar pct={r.pct} label={`${r.employeeName}, ${title}`} />
                        <Pct pct={r.pct} className="w-12 shrink-0 text-right" />
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums text-primary">{fmtEGPFull(r.achieved)}</TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums text-secondary">{fmtEGPFull(r.target)}</TableCell>
                    <TableCell className="whitespace-nowrap text-right"><Remaining t={r} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ol className="space-y-3 lg:hidden">
            {visible.map(r => (
              <li key={r.employeeId} className="rounded-xl border border-border bg-surface-card p-4">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <p className="min-w-0 truncate font-semibold text-primary">
                    {r.achieved > 0 && <span className="mr-2 tabular-nums text-muted">{r.rank}.</span>}{r.employeeName}
                  </p>
                  <Pct pct={r.pct} className="text-lg" />
                </div>
                <ProgressBar pct={r.pct} label={`${r.employeeName}, ${title}`} />
                <Figures t={r} className="mt-3" />
              </li>
            ))}
          </ol>
        </section>
      )}

      {person && breakdown && (
        <section aria-labelledby="breakdown" className="rounded-xl border border-border bg-surface-card p-5">
          <h2 id="breakdown" className="mb-4 text-base font-semibold text-primary">
            {person.employeeName} · {period === "year" ? "by quarter" : "by month"}
          </h2>
          <ul className="space-y-3">
            {breakdown.map(b => (
              <li key={b.label}>
                <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                  <span className="font-medium text-primary">{b.label}</span>
                  <span className="tabular-nums text-secondary">
                    {fmtEGPFull(b.t.achieved)} <span className="text-muted">of {fmtEGPFull(b.t.target)}</span>
                    <Pct pct={b.t.pct} className="ml-2" />
                  </span>
                </div>
                <ProgressBar pct={b.t.pct} label={`${person.employeeName}, ${b.label}`} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
