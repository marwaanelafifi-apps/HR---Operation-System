"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  loadDeals, salesProgressForPeriod, onDealsChanged,
  QUARTERLY_SALES_TARGET_EGP, MONTHLY_SALES_TARGET_EGP, YEARLY_SALES_TARGET_EGP,
  SALES_EMPLOYEES,
  type SalesPeriod,
} from "@/lib/deals-store";

const MONTH_FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const MONTH_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function fmtEGP(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M EGP`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K EGP`;
  return `${n.toLocaleString()} EGP`;
}

type Period = "month" | "Q1" | "Q2" | "Q3" | "Q4" | "year";

const PERIODS: { key: Period; label: string }[] = [
  { key: "month", label: "Month" },
  { key: "Q1",    label: "Q1" },
  { key: "Q2",    label: "Q2" },
  { key: "Q3",    label: "Q3" },
  { key: "Q4",    label: "Q4" },
  { key: "year",  label: "Year" },
];

function targetFor(period: Period) {
  if (period === "month") return MONTHLY_SALES_TARGET_EGP;
  if (period === "year")  return YEARLY_SALES_TARGET_EGP;
  return QUARTERLY_SALES_TARGET_EGP;
}

function periodDisplayLabel(period: Period, year: number, month: number) {
  if (period === "month") return `${MONTH_FULL[month]} ${year}`;
  if (period === "year")  return `Full Year ${year}`;
  return `${period} ${year}`;
}

function ProgressBar({ pct, thick }: { pct: number; thick?: boolean }) {
  const color = pct >= 100 ? "bg-emerald-500" : pct >= 60 ? "bg-[#0B4F4B]" : pct >= 30 ? "bg-amber-500" : "bg-rose-400";
  return (
    <div className={cn("w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800", thick ? "h-3" : "h-1.5")}>
      <div className={cn("h-full rounded-full transition-all duration-700", color)} style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  );
}

function pctColor(pct: number) {
  if (pct >= 100) return "text-emerald-600 dark:text-emerald-400";
  if (pct >= 60)  return "text-[#0B4F4B] dark:text-[#8FD4C6]";
  if (pct >= 30)  return "text-amber-600 dark:text-amber-400";
  return "text-rose-500 dark:text-rose-400";
}

export function SalesTargetWorkspace() {
  const now = new Date();
  const [deals, setDeals] = useState(() => loadDeals());
  const [period, setPeriod] = useState<Period>(() => `Q${Math.floor(now.getMonth() / 3) + 1}` as Period);
  const [year, setYear]     = useState(now.getFullYear());
  const [month, setMonth]   = useState(now.getMonth());
  const [empFilter, setEmpFilter] = useState("all");

  useEffect(() => onDealsChanged(() => setDeals(loadDeals())), []);

  const periodData = useMemo(
    () => salesProgressForPeriod(deals, period, year, period === "month" ? month : undefined),
    [deals, period, year, month],
  );

  const visible = empFilter === "all" ? periodData : periodData.filter(t => t.employeeId === empFilter);

  const totalAchieved = periodData.reduce((s, t) => s + t.value, 0);
  const teamTarget    = targetFor(period) * SALES_EMPLOYEES.length;
  const teamPct       = Math.min(100, Math.round((totalAchieved / teamTarget) * 100));
  const avgPct        = Math.round(periodData.reduce((s, t) => s + t.pct, 0) / Math.max(1, periodData.length));
  const topPerformer  = [...periodData].sort((a, b) => b.value - a.value)[0];

  // Breakdown rows for single-employee drilldown
  const breakdown = useMemo(() => {
    if (empFilter === "all") return null;
    if (period === "year") {
      return (["Q1","Q2","Q3","Q4"] as SalesPeriod[]).map(q => {
        const row = salesProgressForPeriod(deals, q, year).find(d => d.employeeId === empFilter);
        return { label: q, value: row?.value ?? 0, target: QUARTERLY_SALES_TARGET_EGP };
      });
    }
    if (period !== "month") {
      const q = parseInt(period.slice(1), 10);
      const start = (q - 1) * 3;
      return [0, 1, 2].map(i => {
        const m = start + i;
        const row = salesProgressForPeriod(deals, "month", year, m).find(d => d.employeeId === empFilter);
        return { label: MONTH_SHORT[m], value: row?.value ?? 0, target: MONTHLY_SALES_TARGET_EGP };
      });
    }
    return null;
  }, [empFilter, period, year, deals]);

  const displayLabel = periodDisplayLabel(period, year, month);

  return (
    <div className="space-y-6 px-4 py-8">
      {/* Header */}
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#0B4F4B]">Management</p>
        <h1 className="text-2xl font-bold text-slate-950 dark:text-white">Sales Targets</h1>
        <p className="mt-1 text-sm text-slate-500">Individual and team revenue progress against targets.</p>
      </div>

      {/* Controls row */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Period tabs */}
        <div className="flex gap-1 rounded-xl border border-[#DCE9E6] bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {PERIODS.map(p => (
            <button key={p.key} onClick={() => setPeriod(p.key)}
              className={cn("rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                period === p.key
                  ? "bg-[#0B4F4B] text-white shadow-sm"
                  : "text-slate-600 hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:text-slate-400 dark:hover:bg-[#133E3C]"
              )}>
              {p.label}
            </button>
          ))}
        </div>

        {/* Month picker */}
        {period === "month" && (
          <select value={month} onChange={e => setMonth(Number(e.target.value))}
            className="rounded-xl border border-[#DCE9E6] bg-white px-3 py-1.5 text-sm text-slate-700 shadow-sm focus:border-[#0B4F4B] focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            {MONTH_FULL.map((m, i) => <option key={i} value={i}>{m}</option>)}
          </select>
        )}

        {/* Year navigator */}
        <div className="flex items-center gap-1 rounded-xl border border-[#DCE9E6] bg-white px-2 py-1 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <button onClick={() => setYear(y => y - 1)}
            className="rounded p-1 text-slate-500 hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:hover:bg-slate-800">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[3.5rem] text-center text-sm font-semibold text-slate-700 dark:text-slate-200">{year}</span>
          <button onClick={() => setYear(y => y + 1)}
            className="rounded p-1 text-slate-500 hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:hover:bg-slate-800">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Employee filter */}
        <select value={empFilter} onChange={e => setEmpFilter(e.target.value)}
          className="rounded-xl border border-[#DCE9E6] bg-white px-3 py-1.5 text-sm text-slate-700 shadow-sm focus:border-[#0B4F4B] focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
          <option value="all">All Salespeople</option>
          {SALES_EMPLOYEES.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>

        <span className="ml-auto text-sm font-semibold text-slate-400">{displayLabel}</span>
      </div>

      {/* Summary tiles */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          {
            label: "Total Achieved",
            value: fmtEGP(totalAchieved),
            sub: `of ${fmtEGP(teamTarget)} team target`,
            accent: "text-[#0B4F4B] dark:text-[#8FD4C6]",
          },
          {
            label: "Team Progress",
            value: `${teamPct}%`,
            sub: "of combined target",
            accent: pctColor(teamPct),
          },
          {
            label: "Avg. per Person",
            value: `${avgPct}%`,
            sub: `target: ${fmtEGP(targetFor(period))}`,
            accent: pctColor(avgPct),
          },
          {
            label: "Top Performer",
            value: topPerformer?.employeeName.split(" ")[0] ?? "—",
            sub: topPerformer && topPerformer.value > 0 ? fmtEGP(topPerformer.value) : "No data yet",
            accent: "text-amber-600 dark:text-amber-400",
          },
        ].map(s => (
          <div key={s.label} className="rounded-2xl border border-[#DCE9E6] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{s.label}</p>
            <p className={cn("mt-1 text-xl font-bold", s.accent)}>{s.value}</p>
            <p className="mt-0.5 text-xs text-slate-400">{s.sub}</p>
          </div>
        ))}
      </div>

      {/* Employee cards */}
      <div className={cn("grid gap-4", empFilter === "all" ? "sm:grid-cols-2" : "grid-cols-1 max-w-xl")}>
        {visible.map(t => (
          <div key={t.employeeId}
            className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            {/* Card header */}
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">{t.employeeName}</p>
                <p className="mt-0.5 text-xs text-slate-400">{displayLabel}</p>
              </div>
              <div className="flex items-center gap-2">
                <TrendingUp className={cn("h-4 w-4", pctColor(t.pct))} />
                <span className={cn("text-2xl font-bold tabular-nums", pctColor(t.pct))}>{t.pct}%</span>
              </div>
            </div>

            {/* Main progress bar */}
            <ProgressBar pct={t.pct} thick />

            {/* Values row */}
            <div className="mt-2 flex items-baseline justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">{fmtEGP(t.value)}</span>
              <span className="text-slate-400">/ {fmtEGP(t.target)} target</span>
            </div>

            {/* Gap or exceed */}
            <p className="mt-1 text-xs">
              {t.value >= t.target
                ? <span className="font-semibold text-emerald-600 dark:text-emerald-400">+{fmtEGP(t.value - t.target)} above target</span>
                : <span className="text-slate-400">{fmtEGP(t.target - t.value)} remaining</span>}
            </p>

            {/* Breakdown (single-employee view: quarter→months or year→quarters) */}
            {empFilter !== "all" && breakdown && breakdown.length > 0 && (
              <div className="mt-5 border-t border-[#DCE9E6] pt-4 dark:border-slate-700">
                <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  {period === "year" ? "Quarterly breakdown" : "Monthly breakdown"}
                </p>
                <div className="space-y-3">
                  {breakdown.map(b => {
                    const bPct = Math.min(100, Math.round((b.value / b.target) * 100));
                    return (
                      <div key={b.label}>
                        <div className="mb-1 flex items-baseline justify-between text-[11px]">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">{b.label}</span>
                          <span className="tabular-nums text-slate-500">
                            {fmtEGP(b.value)}
                            <span className={cn("ml-1.5 font-semibold", pctColor(bPct))}>{bPct}%</span>
                          </span>
                        </div>
                        <ProgressBar pct={bPct} />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
