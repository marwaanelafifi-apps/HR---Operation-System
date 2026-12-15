"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight, Bell, CalendarDays, CheckCircle2, ChevronDown, ChevronRight,
  CircleDashed, Clock3, MapPin,
  Megaphone, Pin, TrendingUp, Umbrella, Users, Phone, RotateCcw,
  Newspaper, Building2, Target, Flame,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { excuseRequests, outsideMeetingRequests, employees } from "@/lib/mock-data";
import { loadEmployees as loadLiveEmployees } from "@/lib/employees-store";
import { loadEmployeeDocs } from "@/lib/employee-documents-store";
import { closeVisit, loadRequests, onRequestsChanged, type VisitRequest } from "@/lib/requests-store";
import { loadLeads, onLeadsChanged, type Lead } from "@/lib/leads-store";
import { loadAnnouncements, onAnnouncementsChanged, type Announcement } from "@/lib/announcements-store";
import { loadDepartments, onDepartmentsChanged, type Department } from "@/lib/departments-store";
import { type DailyTask, type DailyTaskType, type CallsTaskData, type CRMRequest, onCRMChanged, requestsForEmployeeOnDate, loadCRMRequests, loadDailyTasks, deductionsForEmployee, getDayPerformance } from "@/lib/crm-store";
import { loadDeals, salesProgressForPeriod } from "@/lib/deals-store";
import { loadCompetitionConfig, competitionEnabledMap, onCompetitionConfigChanged, COMPETITION_LABELS, type CompetitionMetric } from "@/lib/competition-config";
import { DEFAULT_SCHEDULE, formatDayHours, isDayOff } from "@/lib/work-schedule";
import { readAttendanceRecord } from "@/lib/attendance-store";
import { todayISO, nameInitials, avatarBg, timeLabel as fmtTimeLabel, friendlyDate as friendlyDateUtil } from "@/lib/format";
import { loadCRMTaskConfig } from "@/lib/crm-task-config";
import { useIdentity } from "@/components/identity-context";
import { HomeCompetitionSection } from "@/components/home-competition-section";
import { WAIcon } from "@/components/ui/wa-icon";

const TODAY = todayISO();

// ── Helpers ────────────────────────────────────────────────────────────────────

function isForMe(a: Announcement, depts: Department[], meId: string): boolean {
  if (a.audience === "all") return true;
  if (a.audience === "department") return !!depts.find(d => d.id === a.departmentId)?.memberIds.includes(meId);
  return a.targetIds.includes(meId);
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
}

type AttendanceRecord = { checkIn?: { at: string }; checkOut?: { at: string } };

function loadTodayRecord(): AttendanceRecord {
  return readAttendanceRecord(TODAY);
}

function loadTodayTasks(meId: string): DailyTask[] {
  return loadDailyTasks().filter(t => t.employeeId === meId && t.date === TODAY);
}

function motivationMessage(pct: number): { text: string; tone: "neutral" | "warn" | "good" | "great" } {
  const h = new Date().getHours();
  if (pct === 100) return { text: "All targets hit — outstanding work today!", tone: "great" };
  if (pct >= 75)  return { text: "Almost there — one final push to close the day strong.", tone: "good" };
  if (pct >= 50)  return { text: "Halfway done — stay focused and keep going.", tone: "good" };
  if (pct >= 25)  return { text: "Good start — keep the momentum going.", tone: "neutral" };
  if (h >= 16)    return { text: "Afternoon check — still time to hit your targets today.", tone: "warn" };
  if (h >= 12)    return { text: "Pick up the pace — targets are waiting.", tone: "warn" };
  return { text: "Fresh start — your first task today awaits.", tone: "neutral" };
}



const CRM_TASK_META: { type: DailyTaskType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { type: "ads",       label: "Ads & WhatsApp",   icon: Megaphone },
  { type: "knowledge", label: "Projects in Market", icon: Building2 },
  { type: "calls",     label: "Calls",             icon: Phone },
  { type: "rotation",  label: "Rotation",          icon: RotateCcw },
];

// ── Meeting expandable row ───────────────────────────────────────────────────────
const nameAvatarColor = avatarBg;
const fmtMeetingTime = fmtTimeLabel;
const fmtMeetingDate = friendlyDateUtil;

function MeetingRow({ m, onClose }: { m: VisitRequest; onClose: () => void }) {
  const [open, setOpen] = useState(false);
  const needsClosure = m.status === "approved" && m.date <= TODAY && !m.closed;
  const dayLabel  = fmtMeetingDate(m.date);
  const timeStr   = fmtMeetingTime(m.time);
  const statusLabel = needsClosure ? "Needs closure" : "Upcoming";
  const phone = m.clientNumber;
  return (
    <li className="border-b border-[#DCE9E6] last:border-0 dark:border-slate-800">
      <div className="group relative flex items-center transition hover:bg-[#F5F8F7] dark:hover:bg-slate-800/60">
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          className="flex flex-1 min-w-0 items-center gap-3 px-5 py-3.5 text-left"
        >
          <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${nameAvatarColor(m.clientName || "?")}`}>
            {nameInitials(m.clientName || "?")}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{m.projectName}</p>
            <p className="mt-0.5 truncate text-xs text-muted">
              {statusLabel}{timeStr ? ` · ${timeStr}` : ""}{dayLabel ? ` · ${dayLabel}` : ""}{m.zone ? ` · ${m.zone}` : ""}
            </p>
          </div>
        </button>
        {phone && (
          <div className="flex shrink-0 items-center gap-1 flex pr-2">
            <a
              href={`tel:${phone}`}
              aria-label={`Call ${m.clientName || phone}`}
              onClick={e => e.stopPropagation()}
              className="grid h-8 w-8 place-items-center rounded-full bg-[#E8F3F1] text-[#0B4F4B] transition hover:bg-[#DCE9E6] dark:bg-[#133E3C] dark:text-[#8FD4C6] dark:hover:bg-[#1a4f4c]"
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href={`https://wa.me/${phone.replace(/\D/g, "")}`}
              aria-label={`WhatsApp ${m.clientName || phone} (opens in a new tab)`}
              target="_blank"
              rel="noreferrer"
              onClick={e => e.stopPropagation()}
              className="grid h-8 w-8 place-items-center rounded-full bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400 dark:hover:bg-emerald-950/50"
            >
              <WAIcon />
            </a>
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          className="shrink-0 px-4 py-3.5"
          tabIndex={-1}
          aria-hidden="true"
        >
          <ChevronRight className={`h-4 w-4 transition-transform text-slate-300 ${open ? "rotate-90" : ""}`} />
        </button>
      </div>
      {open && (
        <div className="border-t border-[#DCE9E6] bg-[#F5F8F7] px-5 pb-4 pt-3 dark:border-slate-700 dark:bg-slate-800/40">
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
            <div>
              <p className="font-semibold uppercase tracking-wide text-muted">Client</p>
              <p className="mt-0.5 text-slate-700 dark:text-slate-200">{m.clientName}</p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wide text-muted">Phone</p>
              <p className="mt-0.5 flex items-center gap-1 text-slate-700 dark:text-slate-200">
                <Phone className="h-3 w-3" />{m.clientNumber || "—"}
              </p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wide text-muted">Zone</p>
              <p className="mt-0.5 text-slate-700 dark:text-slate-200">{m.zone || "—"}</p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wide text-muted">Date / Time</p>
              <p className="mt-0.5 text-slate-700 dark:text-slate-200">{dayLabel}{timeStr ? ` · ${timeStr}` : ""}</p>
            </div>
          </div>
          {m.notes && (
            <div className="mt-3 rounded-lg border border-[#DCE9E6] bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted">Notes</p>
              <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">{m.notes}</p>
            </div>
          )}
          <div className="mt-4 flex items-center gap-2">
            {needsClosure ? (
              <button type="button" onClick={onClose}
                className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-600">
                Close meeting
              </button>
            ) : (
              <Link href="/meetings"
                className="rounded-lg bg-[#0B4F4B] px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#063C39]">
                Start
              </Link>
            )}
            <Link href="/meetings"
              className="rounded-lg border border-[#DCE9E6] bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#F5F8F7] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              View
            </Link>
          </div>
        </div>
      )}
    </li>
  );
}

// ── Lead expandable row ───────────────────────────────────────────────────────────
const STATUS_DOT: Record<string, string> = {
  Fresh: "bg-sky-400", New: "bg-blue-400", Contacted: "bg-amber-400",
  Qualified: "bg-emerald-400", Disqualified: "bg-rose-400", Won: "bg-brand-500",
};

function LeadRow({ lead, urgent }: { lead: Lead; urgent?: boolean }) {
  const [open, setOpen] = useState(false);
  const dueToday = lead.nextActionDate?.startsWith(TODAY);
  const phone = lead.clientNumber;
  return (
    <li className={`border-b border-[#DCE9E6] last:border-0 dark:border-slate-800 ${urgent ? "bg-amber-50/60 dark:bg-amber-900/10" : ""}`}>
      <div className="group relative flex items-center transition hover:bg-[#F5F8F7] dark:hover:bg-slate-800/60">
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          className="flex flex-1 min-w-0 items-center gap-3 px-5 py-3.5 text-left"
        >
          <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${nameAvatarColor(lead.clientName || "?")}`}>
            {nameInitials(lead.clientName || "?")}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 truncate">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{lead.clientName}</p>
              {urgent && <span className="shrink-0 rounded-full bg-amber-500 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">NEW</span>}
            </div>
            <p className="mt-0.5 truncate text-xs text-muted">
              {lead.status}{lead.budget ? ` · ${lead.budget}` : ""}{lead.interestType !== "Not Specified" ? ` · ${lead.interestType}` : ""}
            </p>
          </div>
          {dueToday && !urgent && (
            <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">Due</span>
          )}
        </button>
        {phone && (
          <div className="flex shrink-0 items-center gap-1 flex pr-2">
            <a
              href={`tel:${phone}`}
              aria-label={`Call ${lead.clientName || phone}`}
              onClick={e => e.stopPropagation()}
              className="grid h-8 w-8 place-items-center rounded-full bg-[#E8F3F1] text-[#0B4F4B] transition hover:bg-[#DCE9E6] dark:bg-[#133E3C] dark:text-[#8FD4C6] dark:hover:bg-[#1a4f4c]"
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href={`https://wa.me/${phone.replace(/\D/g, "")}`}
              aria-label={`WhatsApp ${lead.clientName || phone} (opens in a new tab)`}
              target="_blank"
              rel="noreferrer"
              onClick={e => e.stopPropagation()}
              className="grid h-8 w-8 place-items-center rounded-full bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400 dark:hover:bg-emerald-950/50"
            >
              <WAIcon />
            </a>
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          className="shrink-0 px-4 py-3.5"
          tabIndex={-1}
          aria-hidden="true"
        >
          <ChevronRight className={`h-4 w-4 transition-transform text-slate-300 ${open ? "rotate-90" : ""}`} />
        </button>
      </div>
      {open && (
        <div className="border-t border-[#DCE9E6] bg-[#F5F8F7] px-5 pb-4 pt-3 dark:border-slate-700 dark:bg-slate-800/40">
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
            <div>
              <p className="font-semibold uppercase tracking-wide text-muted">Phone</p>
              <p className="mt-0.5 flex items-center gap-1 text-slate-700 dark:text-slate-200">
                <Phone className="h-3 w-3" />{lead.clientNumber || "—"}
              </p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wide text-muted">Status</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                <span className={`h-2 w-2 rounded-full ${STATUS_DOT[lead.status] ?? "bg-slate-300"}`} />
                {lead.status}
              </p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wide text-muted">Source</p>
              <p className="mt-0.5 text-slate-700 dark:text-slate-200">{lead.source || "—"}</p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wide text-muted">Budget</p>
              <p className="mt-0.5 font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]">{lead.budget || "—"}</p>
            </div>
          </div>
          {lead.notes && (
            <div className="mt-3 rounded-lg border border-[#DCE9E6] bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted">Notes</p>
              <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">{lead.notes}</p>
            </div>
          )}
          <div className="mt-4">
            <Link href="/leads"
              className="rounded-lg border border-[#DCE9E6] bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#F5F8F7] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              View lead
            </Link>
          </div>
        </div>
      )}
    </li>
  );
}

// ── CRM Request expandable row ──────────────────────────────────────────────────
function CRMRequestRow({ r, isToday }: { r: CRMRequest; isToday: boolean }) {
  const [open, setOpen] = useState(false);
  const phone = r.clientNumber;
  return (
    <li className="border-b border-[#DCE9E6] last:border-0 dark:border-slate-800">
      <div className="group relative flex items-center transition hover:bg-[#F5F8F7] dark:hover:bg-slate-800/60">
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          className="flex flex-1 min-w-0 items-center gap-3 px-5 py-3.5 text-left"
        >
          <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${nameAvatarColor(r.clientName || "?")}`}>
            {nameInitials(r.clientName || "?")}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{r.clientName}</p>
            <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted">
              <span className="min-w-0 truncate">{r.leadSource}</span>
              <span className="text-slate-300">·</span>
              <span className="shrink-0 whitespace-nowrap">{r.budget}</span>
              <span className="text-slate-300">·</span>
              <span className="shrink-0 whitespace-nowrap">{new Date(r.date).toLocaleDateString("en", { month: "short", day: "numeric" })}</span>
            </p>
          </div>
          {isToday && (
            <span className="shrink-0 rounded-full bg-[#E8F3F1] px-2 py-0.5 text-[10px] font-semibold text-[#0B4F4B] dark:bg-[#133E3C] dark:text-[#8FD4C6]">Today</span>
          )}
        </button>
        {phone && (
          <div className="flex shrink-0 items-center gap-1 flex pr-2">
            <a
              href={`tel:${phone}`}
              aria-label={`Call ${r.clientName || phone}`}
              onClick={e => e.stopPropagation()}
              className="grid h-8 w-8 place-items-center rounded-full bg-[#E8F3F1] text-[#0B4F4B] transition hover:bg-[#DCE9E6] dark:bg-[#133E3C] dark:text-[#8FD4C6] dark:hover:bg-[#1a4f4c]"
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href={`https://wa.me/${phone.replace(/\D/g, "")}`}
              aria-label={`WhatsApp ${r.clientName || phone} (opens in a new tab)`}
              target="_blank"
              rel="noreferrer"
              onClick={e => e.stopPropagation()}
              className="grid h-8 w-8 place-items-center rounded-full bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400 dark:hover:bg-emerald-950/50"
            >
              <WAIcon />
            </a>
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          className="shrink-0 px-4 py-3.5"
          tabIndex={-1}
          aria-hidden="true"
        >
          {open
            ? <ChevronDown className="h-4 w-4 text-slate-400" />
            : <ChevronRight className="h-4 w-4 text-slate-300" />}
        </button>
      </div>
      {open && (
        <div className="border-t border-[#DCE9E6] bg-[#F5F8F7] px-5 pb-4 pt-3 dark:border-slate-700 dark:bg-slate-800/40">
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
            <div>
              <p className="font-semibold uppercase tracking-wide text-muted">Phone</p>
              <p className="mt-0.5 flex items-center gap-1 text-slate-700 dark:text-slate-200">
                <Phone className="h-3 w-3" />{r.clientNumber || "—"}
              </p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wide text-muted">Budget</p>
              <p className="mt-0.5 font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]">{r.budget || "—"}</p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wide text-muted">Lead Source</p>
              <p className="mt-0.5 text-slate-700 dark:text-slate-200">{r.leadSource || "—"}</p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wide text-muted">Submitted</p>
              <p className="mt-0.5 text-slate-700 dark:text-slate-200">
                {new Date(r.submittedAt).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" })}
              </p>
            </div>
          </div>
          {r.feedback && (
            <div className="mt-3 rounded-lg border border-[#DCE9E6] bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted">Feedback / Notes</p>
              <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">{r.feedback}</p>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

// ── Component ──────────────────────────────────────────────────────────────────

export function HomeDashboard() {
  const { employeeId: ME_ID, employeeName: ME, employeeRole, department } = useIdentity();
  const ME_PROFILE  = employees.find(e => e.id === ME_ID);
  const IS_SALES    = (ME_PROFILE?.department ?? department) === "Sales";
  const CAN_APPROVE = ["CEO / Owner", "Sales Manager", "Operations Admin"].includes(employeeRole);

  const myVisits   = outsideMeetingRequests.filter(r => r.employeeName === ME);
  const myExcuses  = excuseRequests.filter(r => r.employeeName === ME);
  const usedHours  = myExcuses.filter(r => r.status === "approved").reduce((s, r) => s + r.hoursUsed, 0);
  const pendingCount = [...myVisits, ...myExcuses].filter(r => r.status === "pending").length;

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [depts,   setDepts]   = useState<Department[]>([]);
  const [attend,  setAttend]  = useState<AttendanceRecord>({});
  const [tasks,   setTasks]   = useState<DailyTask[]>([]);
  const [crmReqCount, setCrmReqCount] = useState(0);
  const [config,  setConfig]  = useState(loadCRMTaskConfig());
  const [myMeetings, setMyMeetings] = useState<VisitRequest[]>([]);
  const [myLeadsData, setMyLeadsData] = useState<Lead[]>([]);
  const [competitionWins, setCompetitionWins] = useState<{ label: string; rank: 1 | 2 }[]>([]);
  const [viewingAnn, setViewingAnn] = useState<Announcement | null>(null);
  const [closingMeeting, setClosingMeeting] = useState<VisitRequest | null>(null);

  // Global Escape key — closes any open modal in this workspace
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (viewingAnn) { setViewingAnn(null); return; }
      if (closingMeeting) { setClosingMeeting(null); return; }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [viewingAnn, closingMeeting]);
  const [closeMode, setCloseMode] = useState<"choose" | "office" | "field">("choose");
  const [closeNotes, setCloseNotes] = useState("");
  const [annExpanded, setAnnExpanded] = useState(true);

  // ── Onboarding banner ──
  const [onboardingDismissed, setOnboardingDismissed] = useState(() => {
    if (typeof window === "undefined") return true;
    try { return !!localStorage.getItem(`opshub_onboarding_dismissed_${ME_ID}`); } catch { return true; }
  });
  const isNewEmployee = (() => {
    if (typeof window === "undefined") return false;
    try {
      const emp = loadLiveEmployees().find(e => e.id === ME_ID);
      if (!emp?.welcomeTokenUsedAt) return false;
      const usedMs = new Date(emp.welcomeTokenUsedAt).getTime();
      return Date.now() - usedMs < 30 * 24 * 60 * 60 * 1000;
    } catch { return false; }
  })();
  const pendingDocCount = (() => {
    if (typeof window === "undefined") return 0;
    try { return loadEmployeeDocs(ME_ID).filter(d => d.status === "pending" || d.status === "requested").length; }
    catch { return 0; }
  })();
  function dismissOnboarding() {
    try { localStorage.setItem(`opshub_onboarding_dismissed_${ME_ID}`, "1"); } catch { /* ok */ }
    setOnboardingDismissed(true);
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    const refreshA  = () => setAnnouncements(loadAnnouncements());
    const refreshD  = () => setDepts(loadDepartments());
    const refreshAt = () => setAttend(loadTodayRecord());
    const refreshC  = () => {
      setTasks(loadTodayTasks(ME_ID));
      setCrmReqCount(requestsForEmployeeOnDate(ME_ID, TODAY).length);
      setConfig(loadCRMTaskConfig());
    };
    const refreshM = () => {
      const { visits } = loadRequests();
      const my = visits
        .filter((v: VisitRequest) => v.employeeName === ME && v.status === "approved" && !v.closed)
        .sort((a: VisitRequest, b: VisitRequest) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));
      setMyMeetings(my);
    };
    const computeWins = () => {
      if (!IS_SALES) return;
      const cfg = loadCompetitionConfig();
      const enabled = competitionEnabledMap(cfg);
      if (!Object.values(enabled).some(Boolean)) { setCompetitionWins([]); return; }
      const now = new Date();
      const yr = now.getFullYear(), mo = now.getMonth();
      const dim = new Date(yr, mo + 1, 0).getDate();
      const isoD = (d: number) => `${yr}-${String(mo+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
      const isWknd = (d: number) => { const dow = new Date(yr, mo, d).getDay(); return dow === 5 || dow === 6; };
      const taskCfg = loadCRMTaskConfig();
      const { visits } = loadRequests();
      const salesEmps = employees.filter(e => e.department === "Sales");
      const scores = salesEmps.map(emp => {
        let requests = 0, meetings = 0, projects = 0, calls = 0, cleanDays = 0, tasks = 0;
        const dedDates = new Set(deductionsForEmployee(emp.id).map(d => d.date));
        for (let d = 1; d <= dim; d++) {
          const date = isoD(d);
          if (date > TODAY || isWknd(d)) continue;
          const mtgCount = visits.filter(v => v.employeeName === emp.name && v.date === date).length;
          const perf = getDayPerformance(emp.id, date, () => mtgCount, taskCfg.requestsTarget, taskCfg.meetingsTarget, taskCfg.knowledgeTarget);
          requests += perf.requestsCount; if (perf.meetingsDone) meetings++;
          projects += perf.knowledgeCount; calls += perf.callsCount;
          if (!dedDates.has(date)) cleanDays++;
          if (perf.adsTaskDone) tasks++; if (perf.knowledgeTaskDone) tasks++;
          if (perf.callsTaskDone) tasks++; if (perf.rotationTaskDone) tasks++;
        }
        const allLeads = loadLeads();
        const allDeals = loadDeals();
        const leadsWon = allLeads.reduce((n, l) => {
          if (l.status !== "Won" || l.assignedToId !== emp.id) return n;
          const dt = new Date(`${(l.createdAt ?? "").slice(0,10)}T00:00`);
          return dt.getFullYear() === yr && dt.getMonth() === mo ? n + 1 : n;
        }, 0);
        const dealsCount = allDeals.reduce((n, dl) => {
          if (dl.dealStatus === "Cancelled" || !dl.parties.some(p => p.role === "Sales" && p.employeeId === emp.id)) return n;
          const iso = dl.contractDate || dl.reservationDate; if (!iso) return n;
          const dt = new Date(`${iso}T00:00`);
          return dt.getFullYear() === yr && dt.getMonth() === mo ? n + 1 : n;
        }, 0);
        return { id: emp.id, attendance: cleanDays, tasks, projects, leads: leadsWon, calls, requests, meetings, deals: dealsCount };
      });
      const me = scores.find(s => s.id === ME_ID);
      if (!me) { setCompetitionWins([]); return; }
      const wins: { label: string; rank: 1 | 2 }[] = [];
      const metricKeys: CompetitionMetric[] = ["attendance","tasks","projects","leads","calls","requests","meetings","deals"];
      for (const metric of metricKeys) {
        if (!enabled[metric]) continue;
        const myScore = me[metric as keyof typeof me] as number;
        if (myScore === 0) continue;
        const sorted = [...scores].sort((a, b) => (b[metric as keyof typeof b] as number) - (a[metric as keyof typeof a] as number));
        const rank = sorted.findIndex(s => s.id === ME_ID) + 1;
        if (rank === 1) wins.push({ label: COMPETITION_LABELS[metric], rank: 1 });
        else if (rank === 2) wins.push({ label: COMPETITION_LABELS[metric], rank: 2 });
      }
      setCompetitionWins(wins);
    };

    const refreshLeads = () => {
      const all = loadLeads();
      setMyLeadsData(
        all
          .filter(l => l.assignedToId === ME_ID && l.status !== "Won" && l.status !== "Disqualified")
          .sort((a, b) => {
            // urgent first, then due today, then soonest next action
            if (!!a.assignmentUrgent !== !!b.assignmentUrgent) return a.assignmentUrgent ? -1 : 1;
            const aDue = a.nextActionDate?.startsWith(TODAY) ? 0 : 1;
            const bDue = b.nextActionDate?.startsWith(TODAY) ? 0 : 1;
            if (aDue !== bDue) return aDue - bDue;
            return (a.nextActionDate ?? "").localeCompare(b.nextActionDate ?? "") || b.leadDate.localeCompare(a.leadDate);
          })
          .slice(0, 5)
      );
    };
    refreshA(); refreshD(); refreshAt(); refreshC(); refreshM(); computeWins(); refreshLeads();
    const u1 = onAnnouncementsChanged(refreshA);
    const u2 = onDepartmentsChanged(refreshD);
    const u3 = onCRMChanged(refreshC);
    const u4 = onRequestsChanged(refreshM);
    const u5 = onCompetitionConfigChanged(computeWins);
    const u6 = onLeadsChanged(refreshLeads);
    const iv = setInterval(refreshAt, 30_000);
    return () => { u1(); u2(); u3(); u4(); u5(); u6(); clearInterval(iv); };
  }, [ME_ID, ME]);

  // ── Announcements sorted ──
  const myAnn = announcements
    .filter(a => isForMe(a, depts, ME_ID))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (a.priority !== b.priority) return a.priority === "urgent" ? -1 : 1;
      return b.postedAt.localeCompare(a.postedAt);
    })
    .slice(0, 3);
  const totalForMe = announcements.filter(a => isForMe(a, depts, ME_ID)).length;

  // ── Shift ──
  const schedule    = DEFAULT_SCHEDULE;
  const todayIsOff  = isDayOff(new Date(), schedule);
  const dow         = new Date().getDay();
  const shiftLabel  = todayIsOff ? "Day off" : formatDayHours(schedule.days[dow]);

  // ── CRM progress ──
  const projectsToday = tasks.filter(t => t.taskType === "knowledge").length;
  const knowledgeDone = projectsToday >= config.knowledgeTarget;

  // Calls today — sum freshCalls + oldCalls + delayCalls across any calls task entries
  const callsToday = tasks
    .filter(t => t.taskType === "calls")
    .reduce((n, t) => {
      const d = t.data as CallsTaskData | undefined;
      return n + ((d?.freshCalls ?? 0) + (d?.oldCalls ?? 0) + (d?.delayCalls ?? 0));
    }, 0);

  // Deals closed today where this user is the Sales party
  const dealsToday = (() => {
    try {
      return loadDeals().reduce((n, dl) => {
        if (dl.dealStatus === "Cancelled") return n;
        if (!dl.parties.some(p => p.role === "Sales" && p.employeeId === ME_ID)) return n;
        const iso = dl.contractDate || dl.reservationDate;
        return iso === TODAY ? n + 1 : n;
      }, 0);
    } catch { return 0; }
  })();

  // Current quarter sales target for this user (Sales only)
  const myMonthTarget = (() => {
    if (!IS_SALES) return null;
    try {
      const now = new Date();
      const q = `Q${Math.floor(now.getMonth() / 3) + 1}` as "Q1" | "Q2" | "Q3" | "Q4";
      const rows = salesProgressForPeriod(loadDeals(), q, now.getFullYear());
      return rows.find(r => r.employeeId === ME_ID) ?? null;
    } catch { return null; }
  })();
  function fmtEGPShort(n: number) {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
    if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
    return String(n);
  }

  function isTypeDone(type: DailyTaskType): boolean {
    if (type === "knowledge") return knowledgeDone;
    return tasks.some(t => t.taskType === type);
  }

  // Fractional completion: knowledge counts progress toward target (e.g. 1/2 = 0.5)
  const crmFraction =
    (tasks.some(t => t.taskType === "ads")      ? 1 : 0) +
    Math.min(projectsToday / config.knowledgeTarget, 1) +
    (tasks.some(t => t.taskType === "calls")     ? 1 : 0) +
    (tasks.some(t => t.taskType === "rotation")  ? 1 : 0);
  const crmTotal = 4;
  const crmDone  = (["ads", "knowledge", "calls", "rotation"] as DailyTaskType[]).filter(isTypeDone).length;
  const crmPct   = Math.round((crmFraction / crmTotal) * 100);
  const { text: motivText, tone: motivTone } = motivationMessage(crmPct);

  // ── Attendance status ──
  const isCheckedIn  = Boolean(attend.checkIn);
  const isCheckedOut = Boolean(attend.checkOut);
  const attendStatus = isCheckedOut ? "done" : isCheckedIn ? "in" : "out";

  const statusConfig = {
    done: { label: "Shift complete",   dot: "bg-emerald-500", text: "text-emerald-700 dark:text-emerald-400", border: "border-emerald-200 dark:border-emerald-900", bg: "bg-emerald-50 dark:bg-emerald-950/30" },
    in:   { label: `In since ${attend.checkIn ? fmtTime(attend.checkIn.at) : "—"}`, dot: "bg-teal-500", text: "text-teal-700 dark:text-teal-400", border: "border-teal-200 dark:border-teal-900", bg: "bg-teal-50 dark:bg-teal-950/30" },
    out:  { label: "Not checked in",  dot: "bg-rose-500",    text: "text-rose-700 dark:text-rose-400",    border: "border-rose-200 dark:border-rose-900", bg: "bg-rose-50 dark:bg-rose-950/20" },
  }[attendStatus];

  const motivColors = {
    neutral: "bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800/60 dark:border-slate-700 dark:text-slate-300",
    warn:    "bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-400",
    good:    "bg-teal-50 border-teal-200 text-teal-700 dark:bg-teal-950/30 dark:border-teal-800 dark:text-teal-400",
    great:   "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-400",
  }[motivTone];

  const motivIcon = {
    neutral: Flame,
    warn:    Target,
    good:    TrendingUp,
    great:   CheckCircle2,
  }[motivTone];
  const MotivIcon = motivIcon;

  // ── Today's meetings (current user's approved, not-yet-closed visits) ──
  const upcomingMeetings = myMeetings.slice(0, 3);

  return (
    <div className="space-y-4 pb-6">

      {/* ── Onboarding welcome banner (new employees only) ── */}
      {isNewEmployee && !onboardingDismissed && (
        <div className="relative overflow-hidden rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 px-5 py-4 dark:border-teal-800 dark:from-teal-950/40 dark:to-emerald-950/30">
          <button
            onClick={dismissOnboarding}
            className="absolute right-3 top-3 rounded-full p-1 text-teal-400 hover:bg-teal-100 hover:text-teal-600 dark:hover:bg-teal-900/40"
            aria-label="Dismiss"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
          <div className="flex items-start gap-4 pr-6">
            <span className="text-3xl leading-none">🎉</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-teal-900 dark:text-teal-100">Welcome aboard, {ME.split(" ")[0]}!</p>
              <p className="mt-0.5 text-[13px] text-teal-700 dark:text-teal-300">
                Your account is ready. Take a moment to complete your profile and submit any outstanding documents.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B4F4B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B4F4B]/90"
                >
                  View my profile
                  {pendingDocCount > 0 && (
                    <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">{pendingDocCount}</span>
                  )}
                </Link>
                <button
                  onClick={dismissOnboarding}
                  className="rounded-xl border border-teal-200 px-3 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-100 dark:border-teal-700 dark:text-teal-300 dark:hover:bg-teal-900/40"
                >
                  Got it
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Hero ── */}
      <header className="relative overflow-hidden rounded-3xl border border-[#0B4F4B]/20 bg-gradient-to-br from-[#0d5f58] via-[#0B4F4B] to-[#052e2b] px-5 py-4 text-white shadow-2xl shadow-[#0B4F4B]/20 sm:px-6 sm:py-5">
        {/* Decorative blobs */}
        <span className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-[#8FD4C6]/10 blur-3xl" />
        <span className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-[#8FD4C6]/8 blur-3xl" />
        <span className="pointer-events-none absolute right-1/3 top-0 h-32 w-32 rounded-full bg-white/[0.03] blur-2xl" />
        {/* Subtle grid overlay */}
        <span className="pointer-events-none absolute inset-0 opacity-[0.03]" style={{ backgroundImage: "radial-gradient(circle, white 1px, transparent 1px)", backgroundSize: "28px 28px" }} />

        {/* ── 2-col layout: left = controls, right = announcements ── */}
        <div className="relative grid gap-5 lg:grid-cols-[1fr_320px]">

          {/* Left column */}
          <div className="min-w-0">
            {/* Greeting row: left = name/role, right = stat chips + attendance pill */}
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">
                  {new Date().toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
                </p>
                <h1 className="mt-1 text-2xl font-semibold leading-tight tracking-[-0.03em]">
                  {greeting()}, {ME.split(" ")[0]} 👋
                </h1>
                <p className="mt-0.5 flex items-center gap-2 text-sm text-white/65">
                  <span>{ME_PROFILE?.role}</span>
                  <span className="text-white/35">·</span>
                  <MapPin className="h-3.5 w-3.5 text-white/40" />
                  <span>{ME_PROFILE?.location}</span>
                </p>
              </div>

            </div>

            {/* Competition win motivation — left column */}
            {IS_SALES && competitionWins.length > 0 && (() => {
              const first  = competitionWins.filter(w => w.rank === 1);
              const second = competitionWins.filter(w => w.rank === 2);
              const topRank = first.length > 0 ? 1 : 2;
              const headline = topRank === 1
                ? first.length === 1
                  ? `You're #1 in ${first[0].label} this month!`
                  : `You're leading ${first.length} categories this month!`
                : second.length === 1
                  ? `You're #2 in ${second[0].label} — one more push!`
                  : `You're top-2 in ${second.length} categories — keep pushing!`;
              const sub = topRank === 1
                ? "Keep the momentum — the team is right behind you."
                : "One step from the top — you can take the lead today.";
              return (
                <div className={`mt-3 flex items-center gap-3 rounded-2xl border px-4 py-3 ${
                  topRank === 1
                    ? "border-amber-400/25 bg-gradient-to-r from-amber-400/[0.12] to-amber-500/[0.06]"
                    : "border-sky-400/20 bg-gradient-to-r from-sky-400/[0.09] to-sky-500/[0.04]"
                }`}>
                  <span className="text-xl leading-none">{topRank === 1 ? "🏆" : "🥈"}</span>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-bold ${topRank === 1 ? "text-amber-100" : "text-sky-100"}`}>{headline}</p>
                    <p className={`mt-0.5 text-[11px] ${topRank === 1 ? "text-amber-200/50" : "text-sky-200/50"}`}>{sub}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {first.map(w => (
                        <span key={w.label} className="rounded-full border border-amber-400/25 bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">#1 {w.label}</span>
                      ))}
                      {second.map(w => (
                        <span key={w.label} className="rounded-full border border-sky-400/20 bg-sky-400/10 px-2 py-0.5 text-[10px] font-semibold text-sky-200">#2 {w.label}</span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Today's targets strip — Sales only */}
            {IS_SALES && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-2.5">
                <Target className="h-3.5 w-3.5 shrink-0 text-white/35" />
                <span className="text-[10px] font-semibold uppercase tracking-widest text-white/35">Today</span>
                {CRM_TASK_META.map(({ type, label, icon: Icon }) => {
                  const done    = isTypeDone(type);
                  const partial = type === "knowledge" && projectsToday > 0 && !done;
                  return (
                    <Link key={type} href="/crm/tasks"
                      className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition ${
                        done    ? "bg-emerald-400/15 text-emerald-200 hover:bg-emerald-400/20"
                        : partial ? "bg-amber-400/15 text-amber-200 hover:bg-amber-400/20"
                        : "bg-white/[0.06] text-white/50 hover:bg-white/10 hover:text-white/80"
                      }`}>
                      {done ? <CheckCircle2 className="h-3 w-3 text-emerald-300" /> : <Icon className={`h-3 w-3 ${partial ? "text-amber-300" : "text-white/35"}`} />}
                      <span>{label}</span>
                      {partial && <span className="font-bold text-amber-100">{projectsToday}/{config.knowledgeTarget}</span>}
                    </Link>
                  );
                })}
                <div className="flex shrink-0 items-center gap-2">
                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-[#8FD4C6] transition-all duration-500" style={{ width: `${crmPct}%` }} />
                  </div>
                  <span className="w-7 text-right text-xs font-bold text-white/40 tabular-nums">{crmPct}%</span>
                </div>
                <Link href="/crm/tasks" className="shrink-0 text-xs font-semibold text-white/35 transition hover:text-white">Go →</Link>
                <div className="flex-1" />
                {myMonthTarget && (() => {
                  const qLabel = `Q${Math.floor(new Date().getMonth() / 3) + 1}`;
                  return (
                    <Link href="/client-lifecycle"
                      className="flex shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-1 transition hover:bg-white/10">
                      <TrendingUp className="h-3 w-3 shrink-0 text-[#8FD4C6]" />
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1">
                          <span className="text-[9px] font-semibold uppercase tracking-widest text-white/50">{qLabel} Target</span>
                          <span className={`text-[10px] font-bold ${myMonthTarget.pct >= 100 ? "text-emerald-200" : myMonthTarget.pct >= 50 ? "text-[#8FD4C6]" : "text-white/50"}`}>{myMonthTarget.pct}%</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <div className="h-1 w-14 overflow-hidden rounded-full bg-white/10">
                            <div className="h-full rounded-full bg-[#8FD4C6] transition-all duration-500" style={{ width: `${Math.min(myMonthTarget.pct, 100)}%` }} />
                          </div>
                          <span className="whitespace-nowrap text-[9px] tabular-nums text-white/35">{fmtEGPShort(myMonthTarget.value)}/{fmtEGPShort(myMonthTarget.target)} EGP</span>
                        </div>
                      </div>
                    </Link>
                  );
                })()}
              </div>
            )}
          </div>

          {/* Right column: Announcements */}
          {myAnn.length > 0 && (
            <div className="hidden lg:flex lg:flex-col gap-3">
          {myAnn.length > 0 && (
            <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.05]">
              <div className="flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-2">
                  <Newspaper className="h-3.5 w-3.5 text-white/50" />
                  <span className="text-xs font-semibold uppercase tracking-widest text-white/50">Announcements</span>
                  {totalForMe > 1 && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/60">{totalForMe}</span>}
                </div>
                <Link href="/announcements" className="flex items-center gap-1 text-xs font-semibold text-white/50 transition hover:text-white">
                  See all <ChevronRight className="h-3 w-3" />
                </Link>
              </div>
              <ul className="flex-1 divide-y divide-white/[0.07] overflow-y-auto">
                {myAnn.map(ann => {
                  const isUrgent = ann.priority === "urgent";
                  return (
                    <li key={ann.id} onClick={() => setViewingAnn(ann)} className="flex cursor-pointer items-start gap-3 border-t border-white/[0.07] px-4 py-3 transition hover:bg-white/[0.06]">
                      <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg ${isUrgent ? "bg-rose-500/20 text-rose-300" : ann.pinned ? "bg-amber-400/20 text-amber-300" : "bg-white/10 text-white/50"}`}>
                        {isUrgent ? <Bell className="h-3.5 w-3.5" /> : ann.pinned ? <Pin className="h-3.5 w-3.5" /> : <Megaphone className="h-3.5 w-3.5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-white">{ann.title}</p>
                          {isUrgent && <span className="rounded-full bg-rose-500/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-200">Urgent</span>}
                          {ann.pinned && !isUrgent && <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">Pinned</span>}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-white/50">{ann.body}</p>
                      </div>
                      <span className="shrink-0 text-[11px] text-white/35">{new Date(ann.postedAt).toLocaleDateString("en", { month: "short", day: "numeric" })} {new Date(ann.postedAt).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" })}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          </div>
          )}
        </div>
      </header>

      {/* ── HR Quick Actions ── */}
      <div className="grid gap-3 sm:grid-cols-2">

        {/* Card 1: Attendance & Excuse */}
        <div className="overflow-hidden rounded-xl border border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#DCE9E6] dark:border-slate-800">
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#0B4F4B] dark:text-[#8FD4C6]" />
              <span className="text-xs font-semibold text-slate-700 dark:text-white">Attendance</span>
            </div>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              attendStatus === "in"   ? "bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300"
              : attendStatus === "done" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
              : "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
            }`}>{statusConfig.label}</span>
          </div>
          {/* Rows */}
          <div className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
            <Link href="/requests/excuse?tab=attendance"
              className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#F5F8F7] dark:hover:bg-slate-800/50">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#E8F3F1] dark:bg-[#133E3C]">
                <CalendarDays className="h-4 w-4 text-[#0B4F4B] dark:text-[#8FD4C6]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {attendStatus === "out" ? "Check In" : attendStatus === "in" ? "Check Out" : "Shift Complete"}
                </p>
                <p className="text-[11px] text-muted truncate">
                  {attendStatus === "out" ? `Shift: ${shiftLabel}` : attendStatus === "in" ? `In at ${fmtTime(attend.checkIn!.at)}` : `${fmtTime(attend.checkIn!.at)} → ${fmtTime(attend.checkOut!.at)}`}
                </p>
              </div>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300 dark:text-slate-600" />
            </Link>
            <Link href="/requests/excuse?tab=excuse"
              className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#F5F8F7] dark:hover:bg-slate-800/50">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber-50 dark:bg-amber-950/20">
                <Clock3 className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">Excuse Hours</p>
                  <span className="text-[11px] tabular-nums text-muted">
                    <span className="font-bold text-amber-600 dark:text-amber-400">{usedHours}</span>
                    <span className="text-muted"> / 4 hrs used</span>
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${Math.min((usedHours / 4) * 100, 100)}%` }} />
                </div>
                <p className="mt-0.5 text-[10px] text-muted">{4 - usedHours} hrs remaining this month</p>
              </div>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300 dark:text-slate-600" />
            </Link>
          </div>
        </div>

        {/* Card 2: HR Leaves & Letters */}
        <div className="overflow-hidden rounded-xl border border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#DCE9E6] dark:border-slate-800">
            <div className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-[#0B4F4B] dark:text-[#8FD4C6]" />
              <span className="text-xs font-semibold text-slate-700 dark:text-white">HR Leaves & Letters</span>
            </div>
            {pendingCount > 0 && (
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">{pendingCount} pending</span>
            )}
          </div>
          <div className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
            <Link href="/requests/excuse?tab=vacation"
              className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#F5F8F7] dark:hover:bg-slate-800/50">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sky-50 dark:bg-sky-950/20">
                <Umbrella className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">Vacation Request</p>
                <p className="text-[11px] text-muted">Annual leave or time-off</p>
              </div>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300 dark:text-slate-600" />
            </Link>
            <Link href="/requests/excuse?tab=letter"
              className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#F5F8F7] dark:hover:bg-slate-800/50">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-info-50 dark:bg-blue-950/20">
                <Newspaper className="h-4 w-4 text-info-700 dark:text-blue-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">HR Letter</p>
                <p className="text-[11px] text-muted">Employment certificates & documents</p>
              </div>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300 dark:text-slate-600" />
            </Link>
          </div>
        </div>

      </div>

      {/* ── Cards: Leads, Client Requests, Client Meetings — 3-col row ── */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-3">

          {/* Leads */}
          {(() => {
            const urgentLeads = myLeadsData.filter(l => !!l.assignmentUrgent);
            const dueCount    = myLeadsData.filter(l => l.nextActionDate?.startsWith(TODAY) && !l.assignmentUrgent).length;
            return (
              <section className="h-full min-w-0 rounded-2xl border border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-[#DCE9E6] px-5 py-4 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#0B4F4B] dark:text-[#8FD4C6]" />
                    <h2 className="text-base font-semibold">Leads</h2>
                    {urgentLeads.length > 0 && (
                      <span className="animate-pulse rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white">{urgentLeads.length} new assigned</span>
                    )}
                    {dueCount > 0 && urgentLeads.length === 0 && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-950 dark:text-amber-300">{dueCount} due</span>
                    )}
                  </div>
                  <Link href="/leads" className="text-sm font-semibold text-[#0B4F4B] hover:underline dark:text-[#8FD4C6]">See all</Link>
                </div>
                {urgentLeads.length > 0 && (
                  <Link href="/leads" className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-5 py-3 text-sm font-medium text-amber-800 transition hover:bg-amber-100 dark:border-amber-800/30 dark:bg-amber-900/15 dark:text-amber-300">
                    <span className="text-base">🔔</span>
                    <span>Your manager assigned {urgentLeads.length} urgent lead{urgentLeads.length > 1 ? "s" : ""} — open now</span>
                    <ArrowRight className="ml-auto h-4 w-4 shrink-0" />
                  </Link>
                )}
                {myLeadsData.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-10 text-center">
                    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#F5F8F7] dark:bg-slate-800">
                      <Users className="h-5 w-5 text-slate-300 dark:text-slate-600" />
                    </div>
                    <p className="text-sm font-medium text-muted">No active leads assigned</p>
                  </div>
                ) : (
                  <ul className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
                    {myLeadsData.map(l => <LeadRow key={l.id} lead={l} urgent={!!l.assignmentUrgent} />)}
                  </ul>
                )}
              </section>
            );
          })()}

          {/* Client Meetings */}
          <section className="h-full min-w-0 rounded-2xl border border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#DCE9E6] px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-[#0B4F4B] dark:text-[#8FD4C6]" />
                <h2 className="text-base font-semibold">Client Meetings</h2>
                {upcomingMeetings.length > 0 && (
                  <span className="rounded-full bg-[#E8F3F1] px-2 py-0.5 text-[11px] font-bold text-[#0B4F4B] dark:bg-[#133E3C] dark:text-[#8FD4C6]">{upcomingMeetings.length}</span>
                )}
              </div>
              <Link href="/meetings" className="text-sm font-semibold text-[#0B4F4B] hover:underline dark:text-[#8FD4C6]">See all</Link>
            </div>
            {upcomingMeetings.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-10 text-center">
                <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#F5F8F7] dark:bg-slate-800">
                  <CalendarDays className="h-5 w-5 text-[#0B4F4B]/40 dark:text-[#8FD4C6]/40" />
                </div>
                <p className="text-sm font-medium text-muted">No meetings scheduled</p>
                <Link href="/meetings/request"
                  className="rounded-lg bg-[#0B4F4B] px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#093E3B]">
                  Schedule a Meeting
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
                {upcomingMeetings.map(m => <MeetingRow key={m.id} m={m} onClose={() => { setClosingMeeting(m); setCloseNotes(""); }} />)}
              </ul>
            )}
          </section>

          {/* Client Requests — from CRM store, same data as CRM Client Requests page */}
          {(() => {
            const allReqs = loadCRMRequests().filter(r => r.employeeId === ME_ID);
            const recent  = [...allReqs].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)).slice(0, 5);
            const todayCount = allReqs.filter(r => r.date === TODAY).length;
            return (
              <section className="h-full min-w-0 rounded-2xl border border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between border-b border-[#DCE9E6] px-5 py-4 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#0B4F4B] dark:text-[#8FD4C6]" />
                    <h2 className="text-base font-semibold">Client Requests</h2>
                    {todayCount > 0 && (
                      <span className="rounded-full bg-[#E8F3F1] px-2 py-0.5 text-[11px] font-bold text-[#0B4F4B] dark:bg-[#133E3C] dark:text-[#8FD4C6]">{todayCount} today</span>
                    )}
                  </div>
                  <Link href="/crm/requests" className="text-sm font-semibold text-[#0B4F4B] hover:underline dark:text-[#8FD4C6]">See all</Link>
                </div>
                {recent.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-10 text-center">
                    <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#F5F8F7] dark:bg-slate-800">
                      <Users className="h-5 w-5 text-slate-300 dark:text-slate-600" />
                    </div>
                    <p className="text-sm font-medium text-muted">No client requests yet</p>
                  </div>
                ) : (
                  <ul>
                    {recent.map(r => (
                      <CRMRequestRow key={r.id} r={r} isToday={r.date === TODAY} />
                    ))}
                  </ul>
                )}
              </section>
            );
          })()}
        </div>{/* end 3-col cards grid */}


      {/* ── Competition (sales users only, admin-controlled) ── */}
      {IS_SALES && <HomeCompetitionSection />}

      {/* ── Announcement detail modal ── */}
      {viewingAnn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={() => setViewingAnn(null)}>
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div className={`flex items-start gap-3 px-6 py-5 ${viewingAnn.priority === "urgent" ? "bg-rose-50 dark:bg-rose-950/30" : viewingAnn.pinned ? "bg-amber-50 dark:bg-amber-950/20" : "bg-[#F5F8F7] dark:bg-slate-800"}`}>
              <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${viewingAnn.priority === "urgent" ? "bg-rose-100 text-rose-500 dark:bg-rose-900/40 dark:text-rose-400" : viewingAnn.pinned ? "bg-amber-100 text-amber-500 dark:bg-amber-900/40 dark:text-amber-400" : "bg-white text-slate-400 dark:bg-slate-700 dark:text-slate-500"}`}>
                {viewingAnn.priority === "urgent" ? <Bell className="h-4 w-4" /> : viewingAnn.pinned ? <Pin className="h-4 w-4" /> : <Megaphone className="h-4 w-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">{viewingAnn.title}</h2>
                  {viewingAnn.priority === "urgent" && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:bg-rose-900/40 dark:text-rose-400">Urgent</span>}
                  {viewingAnn.pinned && viewingAnn.priority !== "urgent" && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:bg-amber-900/40 dark:text-amber-400">Pinned</span>}
                </div>
                <p className="mt-1 text-xs text-muted">{new Date(viewingAnn.postedAt).toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric" })} · {new Date(viewingAnn.postedAt).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" })}</p>
              </div>
              <button type="button" onClick={() => setViewingAnn(null)} className="ml-2 rounded-full p-1.5 text-slate-400 transition hover:bg-black/5 hover:text-slate-600 dark:hover:bg-white/10">
                <ChevronDown className="h-5 w-5 rotate-[-90deg]" />
              </button>
            </div>
            {/* Body */}
            <div className="px-6 py-5">
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{viewingAnn.body}</p>
            </div>
            {/* Footer */}
            <div className="flex justify-end border-t border-[#DCE9E6] px-6 py-3 dark:border-slate-800">
              <Link href="/announcements" onClick={() => setViewingAnn(null)} className="text-sm font-semibold text-[#0B4F4B] hover:underline dark:text-[#8FD4C6]">
                See all announcements →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* ── Close meeting modal ── */}
      {closingMeeting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
            {/* Header */}
            <div className="flex items-start justify-between border-b border-[#DCE9E6] px-6 py-4 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-600">Close meeting</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">{closingMeeting.projectName}</p>
                <p className="text-xs text-muted">{closingMeeting.clientName} · {closingMeeting.zone}</p>
              </div>
              <button type="button" onClick={() => { setClosingMeeting(null); setCloseMode("choose"); setCloseNotes(""); }}
                className="ml-4 rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800">
                <ChevronDown className="h-5 w-5 rotate-[-90deg]" />
              </button>
            </div>

            {/* Body */}
            <div className="px-6 py-5 space-y-4">
              {/* Step 1 — choose checkout method */}
              {closeMode === "choose" && (
                <div className="space-y-3">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">How are you checking out?</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button type="button" onClick={() => setCloseMode("field")}
                      className="flex flex-col gap-1 rounded-xl border-2 border-emerald-300 bg-white p-3 text-left transition hover:border-emerald-500 dark:bg-slate-800">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                        <MapPin className="h-4 w-4" />Close &amp; Check Out Now
                      </span>
                      <span className="text-xs text-muted">Your GPS location is captured as today&apos;s checkout. Meeting notes required.</span>
                    </button>
                    <button type="button" onClick={() => setCloseMode("office")}
                      className="flex flex-col gap-1 rounded-xl border-2 border-slate-200 bg-white p-3 text-left transition hover:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
                        <Building2 className="h-4 w-4" />Close meeting only
                      </span>
                      <span className="text-xs text-muted">You will check out from the office later. Meeting notes required.</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Step 2 — outcome notes */}
              {(closeMode === "office" || closeMode === "field") && (
                <div className="space-y-3">
                  {closeMode === "field" && (
                    <div className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-200">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      Your current GPS location will be captured as the checkout stamp.
                    </div>
                  )}
                  <label className="block">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted">Outcome notes <span className="text-rose-500">*</span></span>
                    <textarea
                      value={closeNotes}
                      onChange={e => setCloseNotes(e.target.value)}
                      rows={4}
                      placeholder="Describe what happened in this meeting…"
                      className="mt-2 w-full resize-none rounded-xl border border-[#DCE9E6] bg-[#F5F8F7] px-4 py-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#0B4F4B] focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    />
                  </label>
                  <button type="button" onClick={() => setCloseMode("choose")}
                    className="text-xs text-muted underline hover:text-slate-600">← Change checkout method</button>
                </div>
              )}
            </div>

            {/* Footer */}
            {(closeMode === "office" || closeMode === "field") && (
              <div className="flex justify-end gap-2 border-t border-[#DCE9E6] px-6 py-4 dark:border-slate-800">
                <button type="button" onClick={() => { setClosingMeeting(null); setCloseMode("choose"); setCloseNotes(""); }}
                  className="rounded-lg border border-[#DCE9E6] px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!closeNotes.trim()}
                  onClick={() => {
                    closeVisit(closingMeeting.id, closeNotes, closeMode);
                    setClosingMeeting(null);
                    setCloseMode("choose");
                    setCloseNotes("");
                    const { visits } = loadRequests();
                    setMyMeetings(visits.filter((v: VisitRequest) => v.employeeName === ME && v.status === "approved" && !v.closed).sort((a: VisitRequest, b: VisitRequest) => a.date.localeCompare(b.date)));
                  }}
                  className="rounded-lg bg-amber-500 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed">
                  Confirm close
                </button>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
