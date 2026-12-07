"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import {
  loadDeals,
  MONTHLY_SALES_TARGET_EGP, QUARTERLY_SALES_TARGET_EGP, YEARLY_SALES_TARGET_EGP,
} from "@/lib/deals-store";
import { MONTH_LABELS_SHORT, fmtEGPCompact, liveSalesProgress } from "./helpers";
import { type SummaryPeriod } from "./types";

export function PerfTargetBar({ label, value, target, pct }: { label: string; value: number; target: number; pct: number }) {
  const barColor = pct >= 100 ? "bg-emerald-500" : pct >= 60 ? "bg-brand-700" : pct >= 30 ? "bg-amber-500" : "bg-rose-400";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className="font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        <span className="tabular-nums text-slate-600 dark:text-slate-300">
          {fmtEGPCompact(value)} <span className="text-slate-400">/ {fmtEGPCompact(target)}</span>
          <span className={`ml-1.5 font-semibold ${pct >= 100 ? "text-emerald-600" : "text-slate-500"}`}>{pct}%</span>
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div className={`h-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function PerfTargetHistory({
  deals, employeeId, year, onYearChange, currentYear,
}: {
  deals: ReturnType<typeof loadDeals>;
  employeeId: string;
  year: number;
  onYearChange: (y: number) => void;
  currentYear: number;
}) {
  const yearProg = liveSalesProgress(deals, "year", year).find(x => x.employeeId === employeeId);
  const quarters = (["Q1", "Q2", "Q3", "Q4"] as const).map(q => ({
    label: q,
    data: liveSalesProgress(deals, q, year).find(x => x.employeeId === employeeId),
  }));
  const months = MONTH_LABELS_SHORT.map((label, i) => ({
    label,
    data: liveSalesProgress(deals, "month", year, i).find(x => x.employeeId === employeeId),
  }));

  if (!yearProg) return null;

  return (
    <div className="mt-5 border-t border-border pt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-muted">History · {year}</h3>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-border bg-surface-card p-0.5">
            <button onClick={() => onYearChange(year - 1)} className="rounded-lg p-1 text-secondary hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-slate-800">
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-14 text-center text-xs font-semibold tabular-nums text-primary">{year}</span>
            <button onClick={() => onYearChange(year + 1)} className="rounded-lg p-1 text-secondary hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-slate-800">
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {year !== currentYear && (
            <button onClick={() => onYearChange(currentYear)}
              className="rounded-xl border border-border bg-surface-card px-3 py-1.5 text-xs font-semibold text-secondary hover:border-brand-700">
              Current
            </button>
          )}
        </div>
      </div>
      <div className="mb-3 rounded-xl border border-border bg-brand-25 p-3 dark:bg-slate-800/50">
        <PerfTargetBar label="Yearly" value={yearProg.value} target={yearProg.target} pct={yearProg.pct} />
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {quarters.map(q => q.data && (
          <div key={q.label} className="rounded-xl border border-border bg-brand-25 p-3 dark:bg-slate-800/50">
            <PerfTargetBar label={q.label} value={q.data.value} target={q.data.target} pct={q.data.pct} />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {months.map(m => m.data && (
          <div key={m.label} className="rounded-xl border border-border bg-brand-25 p-3 dark:bg-slate-800/50">
            <PerfTargetBar label={m.label} value={m.data.value} target={m.data.target} pct={m.data.pct} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DayPerfSalesTarget({ empId, date }: { empId: string; date: string }) {
  const [deals, setDeals] = useState<ReturnType<typeof loadDeals>>([]);
  useEffect(() => { setDeals(loadDeals()); }, []);
  const d = new Date(`${date}T00:00`);
  const year = d.getFullYear();
  const monthIdx = d.getMonth();
  const qLabel = (`Q${Math.floor(monthIdx / 3) + 1}`) as "Q1" | "Q2" | "Q3" | "Q4";
  const [historyYear, setHistoryYear] = useState(year);
  const [showHistory, setShowHistory] = useState(false);

  const month = useMemo(() => liveSalesProgress(deals, "month", year, monthIdx).find(x => x.employeeId === empId), [deals, year, monthIdx, empId]);
  const quarter = useMemo(() => liveSalesProgress(deals, qLabel, year).find(x => x.employeeId === empId), [deals, qLabel, year, empId]);

  if (!month || !quarter) return null;

  return (
    <div className="mb-4 rounded-xl border border-border bg-surface-card p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Sales Target</p>
        <span className="text-[10px] text-muted">{MONTH_LABELS_SHORT[monthIdx]} · {qLabel} {year}</span>
      </div>
      <div className="space-y-2.5">
        <PerfTargetBar label={`${MONTH_LABELS_SHORT[monthIdx]} ${year}`} value={month.value} target={month.target} pct={month.pct} />
        <PerfTargetBar label={`${qLabel} ${year}`} value={quarter.value} target={quarter.target} pct={quarter.pct} />
      </div>
      <div className="mt-3 flex justify-end">
        <button onClick={() => setShowHistory(s => !s)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-card px-2.5 py-1 text-[11px] font-semibold text-link hover:border-brand-700">
          {showHistory ? <Minus className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
          {showHistory ? "Hide history" : "Show history & past years"}
        </button>
      </div>
      {showHistory && (
        <PerfTargetHistory deals={deals} employeeId={empId} year={historyYear} onYearChange={setHistoryYear} currentYear={year} />
      )}
    </div>
  );
}

export function PerfSalesTargets({
  selectedEmpId, onSelectEmp, period, year, month,
}: {
  selectedEmpId: string; onSelectEmp: (id: string) => void; period: SummaryPeriod; year: number; month: number;
}) {
  const [deals, setDeals] = useState<ReturnType<typeof loadDeals>>([]);
  useEffect(() => { setDeals(loadDeals()); }, []);

  const now = new Date();
  const currentYear = now.getFullYear();
  const [historyYear, setHistoryYear] = useState(currentYear);
  const [showHistory, setShowHistory] = useState(false);

  const progress = useMemo(() => {
    if (period === "month") {
      return {
        kind: "month" as const,
        month: liveSalesProgress(deals, "month", year, month),
        quarter: liveSalesProgress(deals, (`Q${Math.floor(month / 3) + 1}`) as "Q1" | "Q2" | "Q3" | "Q4", year),
      };
    }
    return {
      kind: period,
      data: liveSalesProgress(deals, period, year),
    };
  }, [deals, period, year, month]);

  const idsFromData = progress.kind === "month" ? progress.month.map(m => m.employeeId) : progress.data.map(m => m.employeeId);
  const reps = selectedEmpId === "all" ? idsFromData : [selectedEmpId];

  const visible = reps.map(id => {
    if (progress.kind === "month") {
      const m = progress.month.find(x => x.employeeId === id);
      const q = progress.quarter.find(x => x.employeeId === id);
      if (!m || !q) return null;
      return { id, name: m.employeeName, kind: "month" as const, month: m, quarter: q };
    }
    const d = progress.data.find(x => x.employeeId === id);
    if (!d) return null;
    return { id, name: d.employeeName, kind: progress.kind, single: d };
  }).filter((x): x is NonNullable<typeof x> => x !== null);

  if (visible.length === 0) return null;

  const singleEmp = selectedEmpId !== "all";
  const periodHeader = period === "month"
    ? `${MONTH_LABELS_SHORT[month]} · Q${Math.floor(month / 3) + 1} ${year}`
    : period === "year" ? `Year ${year}` : `${period} ${year}`;

  return (
    <section className="mb-6 rounded-2xl border border-border bg-surface-card p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-primary">Sales Targets</h2>
          <p className="mt-0.5 text-xs text-muted">
            Monthly: <b className="text-link">{fmtEGPCompact(MONTHLY_SALES_TARGET_EGP)}</b>
            {" · "}Quarterly: <b className="text-link">{fmtEGPCompact(QUARTERLY_SALES_TARGET_EGP)}</b>
            {" · "}Yearly: <b className="text-link">{fmtEGPCompact(YEARLY_SALES_TARGET_EGP)}</b>
          </p>
        </div>
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">{periodHeader}</span>
      </div>
      <div className={`grid gap-3 ${visible.length === 1 ? "sm:grid-cols-1" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
        {visible.map(v => (
          <button key={v.id} onClick={() => onSelectEmp(v.id)}
            className={`rounded-xl border p-3 text-left transition hover:border-brand-700 ${v.id === selectedEmpId ? "border-brand-700 bg-brand-50 dark:border-brand-300/60 dark:bg-brand-800" : "border-border bg-brand-25 dark:bg-slate-800/50"}`}>
            <p className="text-sm font-semibold text-primary">{v.name}</p>
            <div className="mt-3 space-y-2.5">
              {v.kind === "month" ? (
                <>
                  <PerfTargetBar label={`${MONTH_LABELS_SHORT[month]} ${year}`} value={v.month.value} target={v.month.target} pct={v.month.pct} />
                  <PerfTargetBar label={`Q${Math.floor(month / 3) + 1} ${year}`} value={v.quarter.value} target={v.quarter.target} pct={v.quarter.pct} />
                </>
              ) : (
                <PerfTargetBar label={periodHeader} value={v.single.value} target={v.single.target} pct={v.single.pct} />
              )}
            </div>
          </button>
        ))}
      </div>
      {singleEmp && (
        <>
          <div className="mt-4 flex justify-end">
            <button onClick={() => setShowHistory(s => !s)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-card px-3 py-1.5 text-xs font-semibold text-link transition hover:border-brand-700">
              {showHistory ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {showHistory ? "Hide history" : "Show history & past years"}
            </button>
          </div>
          {showHistory && (
            <PerfTargetHistory deals={deals} employeeId={selectedEmpId} year={historyYear} onYearChange={setHistoryYear} currentYear={currentYear} />
          )}
        </>
      )}
    </section>
  );
}
