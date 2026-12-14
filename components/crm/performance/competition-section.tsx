"use client";

import { useEffect, useMemo, useState } from "react";
import { Star, Trophy } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { getDayPerformance, deductionsForEmployee } from "@/lib/crm-store";
import { loadCRMTaskConfig } from "@/lib/crm-task-config";
import { loadDeals } from "@/lib/deals-store";
import { loadLeads } from "@/lib/leads-store";
import { todayISO, isoDate, daysInMonth } from "@/lib/format";
import {
  COMPETITION_LABELS, DURATION_OPTIONS, competitionEnabledMap, daysRemaining,
  isForever, loadCompetitionConfig, onCompetitionConfigChanged, setCompetitionMetric,
  type CompetitionDuration, type CompetitionMetric,
} from "@/lib/competition-config";
import { nameInitials, avatarBg } from "@/lib/format";
import { useSalesEmployees, isWeekend, periodMonthsFor, countMeetingsForEmployee } from "./helpers";
import { type SummaryPeriod } from "./types";

function BestBoard({
  title, entries, metric, enabled, daysLeft, forever, onEnable, onDisable, canToggle,
}: {
  title: string; entries: { id: string; name: string; score: number }[]; metric?: CompetitionMetric;
  enabled?: boolean; daysLeft?: number | null; forever?: boolean;
  onEnable?: (duration: CompetitionDuration) => void; onDisable?: () => void; canToggle?: boolean;
}) {
  const sorted = [...entries].sort((a, b) => b.score - a.score);
  const [draftDuration, setDraftDuration] = useState<CompetitionDuration>(7);
  return (
    <div className="rounded-2xl border border-border bg-surface-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-brand-700 dark:text-brand-300" />
          <h3 className="text-sm font-semibold text-primary">{title}</h3>
          {canToggle && enabled && forever && (
            <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">Always on</span>
          )}
          {canToggle && enabled && !forever && typeof daysLeft === "number" && daysLeft > 0 && (
            <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">{daysLeft}d left</span>
          )}
        </div>
        {canToggle && metric && onEnable && onDisable && (
          <div className="flex items-center gap-1.5">
            {enabled ? (
              <button type="button" onClick={onDisable}
                className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-700 transition hover:border-rose-300 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                Turn off
              </button>
            ) : (
              <>
                <select aria-label="How long the card shows" value={String(draftDuration)}
                  onChange={e => setDraftDuration(e.target.value === "forever" ? "forever" : (parseInt(e.target.value, 10) as 7 | 14 | 30))}
                  className="rounded-lg border border-border bg-surface-card px-1.5 py-1 text-[10px] font-semibold text-primary">
                  {DURATION_OPTIONS.map(o => (
                    <option key={String(o.value)} value={String(o.value)}>{o.label}</option>
                  ))}
                </select>
                <button type="button" onClick={() => onEnable(draftDuration)}
                  className="rounded-lg bg-brand-700 px-2 py-1 text-[10px] font-semibold text-white hover:bg-brand-800">
                  Enable
                </button>
              </>
            )}
          </div>
        )}
      </div>
      {sorted.length === 0 || sorted.every(e => e.score === 0) ? (
        <p className="py-4 text-center text-xs text-muted">No activity yet</p>
      ) : (
        <div className="flex flex-col gap-1">
          {sorted.map((e, i) => {
            const maxScore = sorted[0]?.score ?? 1;
            const isFirst = i === 0 && e.score > 0;
            const rankColor = i === 0 ? "text-amber-500" : i === 1 ? "text-slate-400" : i === 2 ? "text-orange-400" : "text-muted";
            return (
              <div key={e.id} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${isFirst ? "bg-amber-50 dark:bg-amber-900/20" : "hover:bg-brand-25 dark:hover:bg-slate-800/40"}`}>
                <span className={`w-4 shrink-0 text-center text-[11px] font-bold ${rankColor}`}>{i + 1}</span>
                <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white ${avatarBg(e.name)}`}>
                  {nameInitials(e.name)}
                </div>
                <span className={`flex-1 truncate text-xs font-medium ${isFirst ? "text-primary" : "text-secondary"}`}><bdi>{e.name}</bdi></span>
                {maxScore > 0 && (
                  <div className="hidden w-10 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 sm:block" style={{ height: "4px" }}>
                    <div className={`h-full rounded-full ${isFirst ? "bg-amber-400" : "bg-slate-300 dark:bg-slate-600"}`}
                      style={{ width: `${Math.round((e.score / maxScore) * 100)}%` }} />
                  </div>
                )}
                <span className={`min-w-[1.75rem] text-right text-xs font-bold tabular-nums ${isFirst ? "text-amber-600 dark:text-amber-400" : "text-muted"}`}>
                  {e.score}
                </span>
                {isFirst && <Star className="h-3 w-3 fill-amber-400 text-amber-400" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CompetitionSection({ year, month, period }: { year: number; month: number; period: SummaryPeriod }) {
  const SALES_EMPLOYEES = useSalesEmployees();
  const cfg = loadCRMTaskConfig();
  const today = todayISO();
  const { employeeRole } = useIdentity();
  const canToggle = employeeRole === "CEO / Owner" || employeeRole === "Operations Admin" || employeeRole === "Sales Manager";
  const [cfgRaw, setCfgRaw] = useState(() => loadCompetitionConfig());
  useEffect(() => {
    const unsub = onCompetitionConfigChanged(() => setCfgRaw(loadCompetitionConfig()));
    return unsub;
  }, []);
  const enabledCfg = competitionEnabledMap(cfgRaw);

  const metrics = useMemo(() => {
    const months = periodMonthsFor(period, month);
    const leads = loadLeads();
    const deals = loadDeals();

    return SALES_EMPLOYEES.map(emp => {
      let requests = 0, meetings = 0, projects = 0, calls = 0, cleanDays = 0, tasks = 0;
      const allDeductions = deductionsForEmployee(emp.id);
      const deductionDates = new Set(allDeductions.map(d => d.date));

      for (const m of months) {
        const d_im = daysInMonth(year, m);
        for (let d = 1; d <= d_im; d++) {
          const date = isoDate(year, m, d);
          if (date > today || isWeekend(year, m, d)) continue;
          const perf = getDayPerformance(emp.id, date, (dt) => countMeetingsForEmployee(emp.name, dt), cfg.requestsTarget, cfg.meetingsTarget, cfg.knowledgeTarget);
          requests += perf.requestsCount;
          if (perf.meetingsDone) meetings++;
          projects += perf.knowledgeCount;
          calls += perf.callsCount;
          if (!deductionDates.has(date)) cleanDays++;
          if (perf.adsTaskDone) tasks++;
          if (perf.knowledgeTaskDone) tasks++;
          if (perf.callsTaskDone) tasks++;
          if (perf.rotationTaskDone) tasks++;
        }
      }
      const leadsWon = leads.reduce((n, l) => {
        if (l.status !== "Won") return n;
        if (l.assignedToId !== emp.id) return n;
        const iso = (l.createdAt ?? "").slice(0, 10);
        if (!iso) return n;
        const dt = new Date(`${iso}T00:00`);
        if (dt.getFullYear() !== year) return n;
        if (!months.includes(dt.getMonth())) return n;
        return n + 1;
      }, 0);
      const dealsCount = deals.reduce((n, dl) => {
        if (dl.dealStatus === "Cancelled") return n;
        if (!dl.parties.some(p => p.role === "Sales" && p.employeeId === emp.id)) return n;
        const iso = dl.contractDate || dl.reservationDate;
        if (!iso) return n;
        const dt = new Date(`${iso}T00:00`);
        if (dt.getFullYear() !== year) return n;
        if (!months.includes(dt.getMonth())) return n;
        return n + 1;
      }, 0);

      return { emp, requests, meetings, projects, calls, cleanDays, leadsWon, tasks, dealsCount };
    });
  }, [year, month, period, cfg, today, SALES_EMPLOYEES]);

  const toEntries = (field: (m: typeof metrics[0]) => number) =>
    metrics.map(m => ({ id: m.emp.id, name: m.emp.name, score: field(m) }));

  const cards: { metric: CompetitionMetric; title: string; get: (m: typeof metrics[0]) => number }[] = [
    { metric: "attendance", title: COMPETITION_LABELS.attendance, get: m => m.cleanDays },
    { metric: "tasks",      title: COMPETITION_LABELS.tasks,      get: m => m.tasks },
    { metric: "projects",   title: COMPETITION_LABELS.projects,   get: m => m.projects },
    { metric: "leads",      title: COMPETITION_LABELS.leads,      get: m => m.leadsWon },
    { metric: "calls",      title: COMPETITION_LABELS.calls,      get: m => m.calls },
    { metric: "requests",   title: COMPETITION_LABELS.requests,   get: m => m.requests },
    { metric: "meetings",   title: COMPETITION_LABELS.meetings,   get: m => m.meetings },
    { metric: "deals",      title: COMPETITION_LABELS.deals,      get: m => m.dealsCount },
  ];

  return (
    <section className="mb-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-500" />
          <h2 className="text-base font-bold text-primary">The Best</h2>
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:bg-amber-950/40 dark:text-amber-400">Leaderboard</span>
        </div>
        {canToggle && <p className="text-xs text-muted">Pick a duration and enable to show on sales Home.</p>}
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {cards.map(c => (
          <BestBoard
            key={c.metric}
            title={c.title}
            entries={toEntries(c.get)}
            metric={c.metric}
            enabled={enabledCfg[c.metric]}
            daysLeft={daysRemaining(cfgRaw, c.metric)}
            forever={isForever(cfgRaw, c.metric)}
            onEnable={d => setCompetitionMetric(c.metric, d)}
            onDisable={() => setCompetitionMetric(c.metric, null)}
            canToggle={canToggle}
          />
        ))}
      </div>
    </section>
  );
}
