"use client";

import { useEffect, useMemo, useState } from "react";
import { Star, Trophy } from "lucide-react";
import { employees } from "@/lib/mock-data";
import { loadLeads } from "@/lib/leads-store";
import { loadDeals } from "@/lib/deals-store";
import {
  deductionsForEmployee, getDayPerformance,
} from "@/lib/crm-store";
import { loadCRMTaskConfig } from "@/lib/crm-task-config";
import { loadRequests, type VisitRequest } from "@/lib/requests-store";
import {
  COMPETITION_LABELS, competitionEnabledMap, loadCompetitionConfig,
  onCompetitionConfigChanged, type CompetitionMetric,
} from "@/lib/competition-config";
import { useIdentity } from "@/components/identity-context";

const SALES_EMPLOYEES = employees.filter(e => e.department === "Sales");

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}
function isoDate(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
function isWeekend(year: number, month: number, day: number) {
  const dow = new Date(year, month, day).getDay();
  return dow === 5 || dow === 6;
}
function countMeetingsForEmployee(employeeName: string, date: string): number {
  return loadRequests().visits.filter((v: VisitRequest) =>
    v.employeeName === employeeName && v.date === date,
  ).length;
}

function initialsOf(name: string): string {
  return name.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
}
function avatarColorForName(name: string): string {
  const palette = ["bg-sky-500", "bg-emerald-500", "bg-rose-500", "bg-amber-500", "bg-violet-500", "bg-cyan-500", "bg-indigo-500", "bg-fuchsia-500"];
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return palette[h % palette.length];
}

function HomeBoard({ title, entries, meId }: { title: string; entries: { id: string; name: string; score: number }[]; meId: string }) {
  const sorted = [...entries].sort((a, b) => b.score - a.score);
  const myIdx = sorted.findIndex(e => e.id === meId);
  const me = myIdx >= 0 ? sorted[myIdx] : null;
  const topScore = sorted[0]?.score ?? 0;
  const empty = sorted.length === 0 || sorted.every(e => e.score === 0);

  return (
    <div className="rounded-2xl border border-[#DCE9E6] bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[#0B4F4B] dark:text-[#8FD4C6]" />
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</h3>
        </div>
        {me && me.score > 0 && (
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${myIdx === 0 ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
            {myIdx === 0 ? "🏆 You are #1" : `You are #${myIdx + 1}`}
          </span>
        )}
      </div>

      {empty ? (
        <p className="py-4 text-center text-xs text-slate-400">No activity yet</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {sorted.map((e, i) => {
            const isMe = e.id === meId;
            const isWinner = i === 0 && e.score > 0;
            return (
              <div key={e.id}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 transition ${
                  isMe
                    ? "border border-[#0B4F4B] bg-[#F0F8F6] dark:border-[#8FD4C6]/60 dark:bg-[#133E3C]"
                    : isWinner
                      ? "bg-amber-50 dark:bg-amber-900/20"
                      : ""
                }`}
              >
                <span className={`w-4 text-center text-xs font-bold ${isWinner ? "text-amber-600" : isMe ? "text-[#0B4F4B] dark:text-[#8FD4C6]" : "text-slate-400"}`}>
                  {i + 1}
                </span>
                <div className={`flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-white ${avatarColorForName(e.name)}`}>
                  {initialsOf(e.name)}
                </div>
                <span className={`flex-1 truncate text-sm ${isMe ? "font-bold text-[#0B4F4B] dark:text-[#8FD4C6]" : "font-medium text-slate-700 dark:text-slate-200"}`}>
                  {e.name}{isMe && <span className="ml-1.5 rounded-full bg-[#0B4F4B] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">You</span>}
                </span>
                {isWinner && <Star className="h-4 w-4 fill-amber-400 text-amber-400" />}
              </div>
            );
          })}
        </div>
      )}

      {/* Gap-to-leader call-to-action */}
      {me && !empty && myIdx > 0 && me.score < topScore && (
        <p className="mt-3 border-t border-[#DCE9E6] pt-2.5 text-center text-[11px] text-slate-500 dark:border-slate-700">
          {topScore - me.score === 1 ? "One more to tie the leader!" : `${topScore - me.score} away from the leader`}
        </p>
      )}
    </div>
  );
}

export function HomeCompetitionSection() {
  const { employeeId: meId } = useIdentity();
  const [cfg, setCfg] = useState(() => loadCompetitionConfig());
  useEffect(() => {
    const unsub = onCompetitionConfigChanged(() => setCfg(loadCompetitionConfig()));
    return unsub;
  }, []);

  const enabled = competitionEnabledMap(cfg);
  const anyEnabled = Object.values(enabled).some(Boolean);

  const taskCfg = useMemo(() => loadCRMTaskConfig(), []);
  const today = todayISO();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  const metrics = useMemo(() => {
    const d_im = daysInMonth(year, month);
    const leads = loadLeads();
    const deals = loadDeals();
    return SALES_EMPLOYEES.map(emp => {
      let requests = 0, meetings = 0, projects = 0, calls = 0, cleanDays = 0, tasks = 0;
      const allDeductions = deductionsForEmployee(emp.id);
      const deductionDates = new Set(allDeductions.map(d => d.date));
      for (let d = 1; d <= d_im; d++) {
        const date = isoDate(year, month, d);
        if (date > today || isWeekend(year, month, d)) continue;
        const perf = getDayPerformance(emp.id, date, (dt) => countMeetingsForEmployee(emp.name, dt), taskCfg.requestsTarget, taskCfg.meetingsTarget, taskCfg.knowledgeTarget);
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
      const leadsWon = leads.reduce((n, l) => {
        if (l.status !== "Won") return n;
        if (l.assignedToId !== emp.id) return n;
        const iso = (l.createdAt ?? "").slice(0, 10);
        if (!iso) return n;
        const dt = new Date(`${iso}T00:00`);
        return dt.getFullYear() === year && dt.getMonth() === month ? n + 1 : n;
      }, 0);
      const dealsCount = deals.reduce((n, dl) => {
        if (dl.dealStatus === "Cancelled") return n;
        if (!dl.parties.some(p => p.role === "Sales" && p.employeeId === emp.id)) return n;
        const iso = dl.contractDate || dl.reservationDate;
        if (!iso) return n;
        const dt = new Date(`${iso}T00:00`);
        return dt.getFullYear() === year && dt.getMonth() === month ? n + 1 : n;
      }, 0);
      return { emp, requests, meetings, projects, calls, cleanDays, leadsWon, tasks, dealsCount };
    });
  }, [year, month, today, taskCfg]);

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

  if (!anyEnabled) return null;

  const visible = cards.filter(c => enabled[c.metric]);
  // Pick a grid that fits the active count neatly — never leave big empty space
  const gridClass =
    visible.length === 1 ? "grid-cols-1 max-w-sm" :
    visible.length === 2 ? "grid-cols-1 sm:grid-cols-2 max-w-3xl" :
    visible.length === 3 ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" :
    "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <Trophy className="h-4 w-4 text-[#0B4F4B] dark:text-[#8FD4C6]" />
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500">Competition</p>
        <span className="text-xs text-slate-400">· This month</span>
      </div>
      <div className={`grid gap-3 ${gridClass}`}>
        {visible.map(c => (
          <HomeBoard key={c.metric} title={c.title} entries={toEntries(c.get)} meId={meId} />
        ))}
      </div>
    </section>
  );
}
