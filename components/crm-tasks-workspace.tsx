"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle, Building2, Check, ChevronRight, ClipboardList, Clock,
  Flame, Lock, Megaphone, Phone, Plus, RotateCcw, Tag, Target, TrendingUp,
  CheckCircle2, Wallet, X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { onRequestsChanged, loadRequests, type VisitRequest } from "@/lib/requests-store";
import {
  acknowledgeExtraTask, adjustmentsForEmployeeOnDate, getCustomTaskCompletion,
  onCRMChanged, requestsForEmployeeOnDate, taskForEmployeeOnDate,
  tasksCountForEmployeeOnDate, extraTasksForEmployee,
  type CallsTaskData, type CRMAdjustment, type CRMRequest, type DailyTask, type ExtraTask,
} from "@/lib/crm-store";
import {
  loadCRMTaskConfig, onCRMTaskConfigChanged, customTaskAppliesToDate,
  type CRMTasksConfig,
} from "@/lib/crm-task-config";
import { useIdentity } from "@/components/identity-context";
import { todayISO, fmtLongDate, fmtTimeShort, nameInitials } from "@/lib/format";
import { CRMHistoryWorkspace } from "@/components/crm-history-workspace";
import { AdsTaskForm } from "@/components/crm/tasks/ads-task-form";
import { KnowledgeTaskForm, ProjectTypeSelector } from "@/components/crm/tasks/knowledge-task-form";
import { CallsTaskForm } from "@/components/crm/tasks/calls-task-form";
import { RotationTaskForm } from "@/components/crm/tasks/rotation-task-form";
import { RequestForm } from "@/components/crm/tasks/request-form";
import { MeetingForm } from "@/components/crm/tasks/meeting-form";
import { CustomTaskAckModal, PriorityAssessmentModal } from "@/components/crm/tasks/custom-task-modal";
import type { ProjectType } from "@/lib/crm-store";

// ── Local helpers ─────────────────────────────────────────────────────────────

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4">
      <div className="my-auto w-full max-w-4xl rounded-2xl border border-border bg-surface-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-lg font-semibold text-primary">{title}</h2>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-surface-raised hover:text-primary"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

const TASK_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  ads: Megaphone, knowledge: Building2, calls: Phone, rotation: RotateCcw, extra: ClipboardList,
};

function motivationMessage(pct: number): { text: string; tone: "neutral" | "warn" | "good" | "great" } {
  const h = new Date().getHours();
  if (pct === 100) return { text: "All targets hit — outstanding work today!", tone: "great" };
  if (pct >= 75)   return { text: "Almost there — one final push to close the day strong.", tone: "good" };
  if (pct >= 50)   return { text: "Halfway done — stay focused and keep going.", tone: "good" };
  if (pct >= 25)   return { text: "Good start — keep the momentum going.", tone: "neutral" };
  if (h >= 16)     return { text: "Afternoon check — still time to hit your targets today.", tone: "warn" };
  if (h >= 12)     return { text: "Pick up the pace — targets are waiting.", tone: "warn" };
  return { text: "Fresh start — your first task today awaits.", tone: "neutral" };
}

// ── Types ─────────────────────────────────────────────────────────────────────
type ModalType = "ads" | "knowledge" | "calls" | "rotation" | "request" | "meeting" | null;

type LiveData = {
  requests: CRMRequest[];
  adsTask: DailyTask | undefined;
  knowledgeCount: number;
  callsTask: DailyTask | undefined;
  rotationTask: DailyTask | undefined;
  todayVisits: VisitRequest[];
  extraTasks: ExtraTask[];
  adjustments: CRMAdjustment[];
};

const EMPTY_LIVE: LiveData = {
  requests: [], adsTask: undefined, knowledgeCount: 0,
  callsTask: undefined, rotationTask: undefined,
  todayVisits: [], extraTasks: [], adjustments: [],
};

// ── Main workspace ────────────────────────────────────────────────────────────
export function CRMTasksWorkspace() {
  const { employeeId: ME_ID, employeeName: ME_NAME } = useIdentity();
  const searchParams = useSearchParams();
  const [today] = useState(todayISO);
  const [tab, setTab] = useState<"today" | "history">(() =>
    searchParams.get("tab") === "history" ? "history" : "today"
  );
  const [modal, setModal] = useState<ModalType>(null);
  const [selectedProjectType, setSelectedProjectType] = useState<ProjectType | null>(null);
  const [customTaskModal, setCustomTaskModal] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [live, setLive] = useState<LiveData>(EMPTY_LIVE);
  const [cfg, setCfg] = useState<CRMTasksConfig | null>(null);

  useEffect(() => {
    function refresh() {
      setLive({
        requests: requestsForEmployeeOnDate(ME_ID, today),
        adsTask: taskForEmployeeOnDate(ME_ID, today, "ads"),
        knowledgeCount: tasksCountForEmployeeOnDate(ME_ID, today, "knowledge"),
        callsTask: taskForEmployeeOnDate(ME_ID, today, "calls"),
        rotationTask: taskForEmployeeOnDate(ME_ID, today, "rotation"),
        todayVisits: loadRequests().visits.filter(v => v.employeeName === ME_NAME && v.date === today),
        extraTasks: extraTasksForEmployee(ME_ID).filter(t => t.assignedDate === today),
        adjustments: adjustmentsForEmployeeOnDate(ME_ID, today),
      });
      setCfg(loadCRMTaskConfig());
      setReady(true);
    }
    refresh();
    const unsubCRM = onCRMChanged(refresh);
    const unsubCfg = onCRMTaskConfigChanged(() => setCfg(loadCRMTaskConfig()));
    const unsubReq = onRequestsChanged(refresh);
    return () => { unsubCRM(); unsubCfg(); unsubReq(); };
  }, [today, ME_ID, ME_NAME]);

  if (!ready || !cfg) return null;

  const { requests, adsTask, knowledgeCount, callsTask, rotationTask, todayVisits, extraTasks, adjustments } = live;
  const knowledgeDone = knowledgeCount >= cfg.knowledgeTarget;

  const todayCustomTasks = cfg.customTasks.filter(t => customTaskAppliesToDate(t, today));

  const allTasks = [
    ...todayCustomTasks.map((t, i) => {
      const completion = getCustomTaskCompletion(ME_ID, t.id, today);
      return { key: `custom-${t.id}` as ModalType, num: i + 1, title: t.labelEn, desc: t.description || t.labelAr, done: !!completion, completedAt: completion?.completedAt, dueTime: t.dueTime, priority: true, lockMode: !!t.lockMode, customId: t.id, extraId: undefined as string | undefined };
    }),
    cfg.ads.enabled && { key: "ads" as const, num: todayCustomTasks.length + 1, title: "Ads & WhatsApp Campaign", desc: `Submit ${cfg.ads.linkCount} social media link${cfg.ads.linkCount > 1 ? "s" : ""} posted today`, done: !!adsTask, completedAt: adsTask?.completedAt, priority: false, lockMode: false, customId: undefined as string | undefined, extraId: undefined as string | undefined },
    cfg.knowledge.enabled && { key: "knowledge" as const, num: todayCustomTasks.length + 2, title: "Projects in Market", desc: knowledgeCount > 0 ? knowledgeCount >= cfg.knowledgeTarget ? `${knowledgeCount} assessment${knowledgeCount !== 1 ? "s" : ""} submitted` : `${knowledgeCount}/${cfg.knowledgeTarget} assessments submitted` : `Complete ${cfg.knowledgeTarget} project assessment${cfg.knowledgeTarget !== 1 ? "s" : ""}`, done: knowledgeDone, completedAt: knowledgeDone ? new Date().toISOString() : undefined, priority: false, lockMode: false, customId: undefined as string | undefined, extraId: undefined as string | undefined },
    cfg.calls.enabled && { key: "calls" as const, num: todayCustomTasks.length + 3, title: "Calls", desc: "Log your call activity by category", done: !!callsTask, completedAt: callsTask?.completedAt, priority: false, lockMode: false, customId: undefined as string | undefined, extraId: undefined as string | undefined },
    cfg.rotation.enabled && { key: "rotation" as const, num: todayCustomTasks.length + 4, title: "Rotation", desc: "Log team rotation and add notes", done: !!rotationTask, completedAt: rotationTask?.completedAt, priority: false, lockMode: false, customId: undefined as string | undefined, extraId: undefined as string | undefined },
    ...extraTasks.map((et, i) => {
      const assignedTime = fmtTimeShort(et.createdAt);
      return { key: `extra-${et.id}` as ModalType, num: todayCustomTasks.length + (cfg.ads.enabled ? 1 : 0) + (cfg.knowledge.enabled ? 1 : 0) + (cfg.calls.enabled ? 1 : 0) + (cfg.rotation.enabled ? 1 : 0) + i + 1, title: et.note, desc: `Assigned by manager at ${assignedTime}`, done: et.acknowledged, completedAt: undefined as string | undefined, dueTime: undefined as string | undefined, priority: false, lockMode: false, customId: undefined as string | undefined, extraId: et.id };
    }),
  ].filter(Boolean) as { key: ModalType; num: number; title: string; desc: string; done: boolean; completedAt?: string; dueTime?: string; priority: boolean; lockMode: boolean; customId?: string; extraId?: string }[];

  const tasks = allTasks;
  const doneCount = tasks.filter(t => t.done).length;
  const totalTasks = tasks.length || 4;
  const pct = Math.round((doneCount / totalTasks) * 100);
  const motiv = motivationMessage(pct);
  const MOTIV_ICONS = { neutral: Flame, warn: Target, good: TrendingUp, great: CheckCircle2 } as const;
  const MOTIV_COLORS = {
    neutral: "bg-surface-raised border-border text-secondary",
    warn:    "bg-warning-50 border-warning-200 text-warning-700 dark:bg-warning-950/30 dark:border-warning-800 dark:text-warning-400",
    good:    "bg-brand-25 border-brand-200 text-brand-700 dark:bg-brand-950/30 dark:border-brand-800 dark:text-brand-400",
    great:   "bg-success-50 border-success-200 text-success-700 dark:bg-success-950/30 dark:border-success-800 dark:text-success-400",
  } as const;

  return (
    <div className="pb-10">
      <PageHeader title="Daily Tasks" description={fmtLongDate(today)} />

      <Tabs value={tab} onValueChange={v => setTab(v as "today" | "history")}>
        <TabsList className="mb-6">
          <TabsTrigger value="today">Today</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="today">
          {/* Progress bar + motivation */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-surface-card px-5 py-4">
            <div className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-medium ${MOTIV_COLORS[motiv.tone]}`}>
              {(() => { const I = MOTIV_ICONS[motiv.tone]; return <I className="h-4 w-4 shrink-0" />; })()}
              {motiv.text}
            </div>
            <div className="flex items-center gap-4">
              <span className="text-2xl font-bold text-primary">{doneCount}<span className="text-base font-normal text-muted">/{totalTasks}</span></span>
              <div className="w-32">
                <div className="mb-1 flex justify-between text-xs text-muted">
                  <span>{pct}% done</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-brand-50 dark:bg-slate-800">
                  <div className="h-full rounded-full bg-brand-700 transition-all duration-700" style={{ width: `${pct}%` }} />
                </div>
              </div>
            </div>
          </div>

          {/* Task cards */}
          <div className="mb-8 grid gap-3 sm:grid-cols-2">
            {tasks.map((task) => {
              const isExtra = !!task.extraId;
              const isKnowledge = task.key === "knowledge";
              const iconKey = isExtra ? "extra" : (task.key as string);
              const TaskIcon = TASK_ICONS[iconKey] ?? AlertTriangle;
              const kPct = isKnowledge ? Math.min((knowledgeCount / cfg.knowledgeTarget) * 100, 100) : 0;
              const callTotal = task.key === "calls" && callsTask
                ? (() => { const d = callsTask.data as CallsTaskData; return d.freshCalls + d.oldCalls + d.delayCalls; })()
                : 0;
              return (
                <div key={task.key} className={`flex flex-col rounded-2xl border p-4 ${task.done ? "border-success-200 bg-success-50/60 dark:border-success-900 dark:bg-success-950/20" : task.priority ? "border-warning-300 bg-warning-50 dark:border-warning-800 dark:bg-warning-950/20" : "border-border bg-surface-card"}`}>
                  {/* header row */}
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="relative shrink-0">
                        <div className={`grid h-9 w-9 place-items-center rounded-xl ${task.done ? "bg-success-100 text-success-600 dark:bg-success-900/60 dark:text-success-400" : task.priority ? "bg-warning-100 text-warning-700 dark:bg-warning-950 dark:text-warning-300" : "bg-brand-50 text-brand-700 dark:bg-brand-900 dark:text-brand-300"}`}>
                          {task.done ? <Check className="h-4 w-4" /> : <TaskIcon className="h-4 w-4" />}
                        </div>
                        <span className={`absolute -bottom-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full text-[8px] font-bold ${task.done ? "bg-success-500 text-white" : task.priority ? "bg-warning-500 text-white" : "bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-300"}`}>{task.num}</span>
                      </div>
                      <div className="min-w-0">
                        <p className={`text-sm font-semibold leading-tight ${task.done ? "text-muted line-through" : "text-primary"}`}><bdi>{task.title}</bdi></p>
                        {task.priority && !task.done && <span className="text-[10px] font-bold uppercase tracking-wide text-warning-600 dark:text-warning-400">Priority</span>}
                        {task.dueTime && !task.done && <span className="text-[10px] font-medium text-danger-500 dark:text-danger-400"> · Due {task.dueTime}</span>}
                      </div>
                    </div>
                    <Badge tone={task.done ? "success" : task.priority ? "warning" : "default"} className="shrink-0">
                      {task.done ? "Done" : "To do"}
                    </Badge>
                  </div>
                  {/* progress (knowledge only) */}
                  {isKnowledge && (
                    <div className="mb-2 mt-1">
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="text-muted">{knowledgeCount} / {cfg.knowledgeTarget} assessments</span>
                        <span className={`font-semibold ${knowledgeDone ? "text-success-600 dark:text-success-400" : "text-warning-600 dark:text-warning-400"}`}>{Math.round(kPct)}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-brand-50 dark:bg-slate-800">
                        <div className={`h-full rounded-full transition-all duration-700 ${knowledgeDone ? "bg-success-500" : "bg-brand-700"}`} style={{ width: `${kPct}%` }} />
                      </div>
                    </div>
                  )}
                  {/* count chips */}
                  {task.key === "calls" && callTotal > 0 && (
                    <span className="mb-2 self-start rounded-full bg-success-100 px-2.5 py-0.5 text-xs font-semibold text-success-700 dark:bg-success-950 dark:text-success-300">{callTotal} call{callTotal !== 1 ? "s" : ""} logged</span>
                  )}
                  {task.key === "ads" && adsTask && (
                    <span className="mb-2 self-start rounded-full bg-info-50 px-2.5 py-0.5 text-xs font-semibold text-info-700 dark:bg-info-950 dark:text-info-300">Submitted · pending verification</span>
                  )}
                  {/* description */}
                  <p className="flex-1 text-xs text-muted">
                    {!isKnowledge && task.done && task.completedAt ? `Completed at ${fmtTimeShort(task.completedAt)}` : task.desc}
                  </p>
                  {/* action */}
                  <div className="mt-3 flex justify-end">
                    {isKnowledge ? (
                      <Button size="sm" onClick={() => { setSelectedProjectType(null); setModal("knowledge"); }}>
                        {knowledgeCount > 0 ? "Add more" : "Start"} <ChevronRight className="h-3 w-3" />
                      </Button>
                    ) : isExtra ? (
                      task.done ? null : (
                        <Button size="sm" onClick={() => { acknowledgeExtraTask(task.extraId!); setLive(prev => ({ ...prev, extraTasks: prev.extraTasks.map(t => t.id === task.extraId ? { ...t, acknowledged: true } : t) })); }}>
                          Done <Check className="h-3 w-3" />
                        </Button>
                      )
                    ) : task.done ? null : (
                      <Button
                        size="sm"
                        variant={task.lockMode ? "outline" : "default"}
                        onClick={() => task.customId ? setCustomTaskModal(task.customId) : setModal(task.key)}
                      >
                        {task.lockMode && <Lock className="h-3 w-3" />}
                        Start <ChevronRight className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Performance evaluations */}
          {adjustments.length > 0 && (
            <div className="mb-6 rounded-2xl border border-border bg-surface-card px-4 py-3">
              <p className="mb-2.5 text-[10px] font-bold uppercase tracking-widest text-muted">Performance evaluation</p>
              <div className="flex flex-wrap gap-2">
                {adjustments.map(a => {
                  const isBonus = a.kind === "bonus";
                  return (
                    <div key={a.id} className={`flex min-w-0 items-center gap-2 rounded-xl px-3 py-2 text-xs ${isBonus ? "bg-success-50 dark:bg-success-950/30" : "bg-danger-50 dark:bg-danger-950/40"}`}>
                      <span className={`shrink-0 text-sm font-black leading-none ${isBonus ? "text-success-500" : "text-danger-400"}`}>{isBonus ? "★" : "▼"}</span>
                      <span className="font-medium text-primary" dir={/[؀-ۿ]/.test(a.note) ? "rtl" : "ltr"}><bdi>{a.note}</bdi></span>
                      <span className="shrink-0 text-[10px] text-muted">{fmtTimeShort(a.createdAt)}</span>
                      <span className={`ml-1 shrink-0 rounded-full px-2 py-0.5 font-semibold ${isBonus ? "bg-success-100 text-success-700 dark:bg-success-900 dark:text-success-300" : "bg-danger-100 text-danger-600 dark:bg-danger-900 dark:text-danger-300"}`}>
                        {isBonus ? "+" : "−"}{a.days}d
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Requests & Meetings */}
          <div className="overflow-hidden rounded-2xl border border-border bg-surface-card" id="requests-section">
            <div className="flex items-center justify-between px-5 pt-4 pb-3">
              <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-muted">
                Today&apos;s Requests
                <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700 dark:bg-brand-900 dark:text-brand-300">{requests.length}/{cfg.requestsTarget}</span>
              </h2>
              <button onClick={() => setModal("request")} className="flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300"><Plus className="h-3 w-3" /> New</button>
            </div>
            {requests.length === 0 ? (
              <div className="px-5 pb-5 text-center">
                <p className="text-sm text-muted">No requests submitted yet today.</p>
                <p className="mt-0.5 text-xs text-muted">Target: {cfg.requestsTarget} per day</p>
                <Button size="sm" className="mt-3" onClick={() => setModal("request")}><Plus className="h-3.5 w-3.5" /> Submit First Request</Button>
              </div>
            ) : (
              <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
                {requests.map((req, idx) => (
                  <div key={req.id} className="group relative overflow-hidden rounded-xl border border-border bg-surface-card p-4 shadow-sm transition hover:border-brand-700 hover:shadow-md">
                    <span className="absolute left-0 top-0 h-full w-1 bg-gradient-to-b from-brand-700 to-brand-300" />
                    <div className="flex items-start gap-3 pl-1">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-700 to-brand-800 text-xs font-bold text-white shadow-sm">{nameInitials(req.clientName)}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700 dark:bg-brand-900 dark:text-brand-300">#{idx + 1}</span>
                              <p className="truncate font-semibold text-primary"><bdi>{req.clientName}</bdi></p>
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 text-xs text-muted"><Phone className="h-3 w-3" /><span className="truncate">{req.clientNumber}</span></div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="flex items-center justify-end gap-1 text-xs font-bold text-brand-700 dark:text-brand-300"><Wallet className="h-3 w-3" /><bdi>{req.budget}</bdi></div>
                            <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-muted"><Clock className="h-2.5 w-2.5" />{fmtTimeShort(req.submittedAt)}</div>
                          </div>
                        </div>
                        <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-info-50 px-2 py-0.5 text-[10px] font-medium text-info-700 dark:bg-info-950 dark:text-info-300"><Tag className="h-2.5 w-2.5" />{req.leadSource}</div>
                        {req.feedback && <p className="mt-2 line-clamp-2 border-t border-border pt-2 text-xs italic text-muted">&ldquo;{req.feedback}&rdquo;</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-border" id="meetings-section" />
            <div className="flex items-center justify-between px-5 pt-4 pb-3">
              <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-muted">
                Today&apos;s Meetings
                <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700 dark:bg-brand-900 dark:text-brand-300">{todayVisits.length}/{cfg.meetingsTarget}</span>
              </h2>
              <button onClick={() => setModal("meeting")} className="flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300"><Plus className="h-3 w-3" /> New</button>
            </div>
            {todayVisits.length === 0 ? (
              <div className="px-5 pb-5 text-center">
                <p className="text-sm text-muted">No meetings logged yet today.</p>
                <p className="mt-0.5 text-xs text-muted">Target: {cfg.meetingsTarget} per day</p>
                <Button size="sm" className="mt-3" onClick={() => setModal("meeting")}><Plus className="h-3.5 w-3.5" /> Log First Meeting</Button>
              </div>
            ) : (
              <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
                {todayVisits.map((v, idx) => (
                  <Link key={v.id} href="/meetings" className="group relative overflow-hidden rounded-xl border border-border bg-surface-card p-4 shadow-sm transition hover:border-brand-700 hover:shadow-md">
                    <span className="absolute left-0 top-0 h-full w-1 bg-gradient-to-b from-info-500 to-info-300" />
                    <div className="flex items-start gap-3 pl-1">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-info-600 to-info-700 text-xs font-bold text-white shadow-sm">{nameInitials(v.clientName)}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-info-50 px-1.5 py-0.5 text-[10px] font-semibold text-info-700 dark:bg-info-950 dark:text-info-300">#{idx + 1}</span>
                          <p className="truncate font-semibold text-primary"><bdi>{v.clientName}</bdi></p>
                        </div>
                        <p className="mt-0.5 text-xs text-secondary"><bdi>{v.projectName}</bdi></p>
                        <div className="mt-1 flex items-center gap-1.5 text-[10px] text-muted"><Clock className="h-3 w-3" />{v.time || "—"}</div>
                      </div>
                      <Badge tone={v.status === "approved" ? "success" : v.status === "rejected" ? "danger" : "default"}>{v.status ? v.status.charAt(0).toUpperCase() + v.status.slice(1) : "Pending"}</Badge>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="history">
          <CRMHistoryWorkspace embedded />
        </TabsContent>
      </Tabs>

      {/* Modals */}
      {modal === "ads" && <Modal title="Ads & WhatsApp Campaign" onClose={() => setModal(null)}><AdsTaskForm date={today} onDone={() => setModal(null)} linkCount={cfg.ads.linkCount} /></Modal>}
      {modal === "knowledge" && (
        <Modal title={selectedProjectType ? "Projects in Market" : "Select Project Type"} onClose={() => { setModal(null); setSelectedProjectType(null); }}>
          {selectedProjectType ? (
            <KnowledgeTaskForm date={today} onDone={() => { setModal(null); setSelectedProjectType(null); }} fieldCfg={cfg.knowledge.fields} projectType={selectedProjectType} />
          ) : (
            <ProjectTypeSelector onSelect={t => setSelectedProjectType(t)} />
          )}
        </Modal>
      )}
      {modal === "calls" && <Modal title="Calls" onClose={() => setModal(null)}><CallsTaskForm date={today} onDone={() => setModal(null)} /></Modal>}
      {modal === "rotation" && <Modal title="Rotation" onClose={() => setModal(null)}><RotationTaskForm date={today} onDone={() => setModal(null)} /></Modal>}
      {modal === "request" && <Modal title="New Client Request" onClose={() => setModal(null)}><RequestForm date={today} onDone={() => setModal(null)} onCancel={() => setModal(null)} /></Modal>}
      {modal === "meeting" && <Modal title="Log a Meeting" onClose={() => setModal(null)}><MeetingForm date={today} onDone={() => setModal(null)} onCancel={() => setModal(null)} /></Modal>}

      {customTaskModal && (() => {
        const task = cfg.customTasks.find(t => t.id === customTaskModal);
        if (!task) return null;
        if (task.lockMode) return <PriorityAssessmentModal task={task} date={today} onDone={() => setCustomTaskModal(null)} />;
        return (
          <Modal title={task.labelEn} onClose={() => setCustomTaskModal(null)}>
            <CustomTaskAckModal task={task} date={today} onDone={() => setCustomTaskModal(null)} />
          </Modal>
        );
      })()}
    </div>
  );
}
