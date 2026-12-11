"use client";

import { useEffect, useState } from "react";
import { CATEGORY_PILL } from "@/lib/category-palette";
import {
  Building2, Calendar, Check, ClipboardList, Clock3, FileText, Palmtree, Users, X,
  Megaphone, UserPlus, CheckCircle2, AlertCircle, Link as LinkIcon,
} from "lucide-react";
import { loadEmployees, type Employee } from "@/lib/employees-store";
import { loadEmployeeDocs } from "@/lib/employee-documents-store";
import { HolidaysTab } from "@/components/hr/holidays/holidays-tab";
import { OfficeScheduleTab } from "@/components/hr/office-schedule/office-schedule-tab";
import { HRProfilesTab } from "@/components/hr/profiles/hr-profiles-tab";
import { AnnouncementsWorkspace } from "@/components/announcements-workspace";
import { JobApplicationsWorkspace } from "@/components/job-applications-workspace";
import { decide, loadRequests, onRequestsChanged, type ExcuseRequest } from "@/lib/requests-store";
import { decideHR, loadHRRequests, onHRRequestsChanged, type VacationRequest, type LetterRequest } from "@/lib/hr-requests-store";
import { logAuditEvent } from "@/lib/audit-log";
import { useIdentity } from "@/components/identity-context";
import { hasPermission } from "@/lib/permissions-store";

import { fmtDateGB, fmtWeekdayDate, timeLabel } from "@/lib/format";
type HRTab = "employees" | "office-schedule" | "holidays" | "announcements" | "recruitment" | "approvals";

const TABS: { key: HRTab; label: string; icon: typeof Users }[] = [
  { key: "employees",       label: "Employees",        icon: Users },
  { key: "office-schedule", label: "Office & Schedule", icon: Building2 },
  { key: "holidays",        label: "Holidays",          icon: Calendar },
  { key: "announcements",   label: "Announcements",     icon: Megaphone },
  { key: "recruitment",     label: "Recruitment",      icon: ClipboardList },
  { key: "approvals",       label: "Approvals",         icon: Check },
];

// ── Shared TabBar (same as Approvals page) ───────────────────────────────────
function TabBar<T extends string>({ options, value, onChange }: { options: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-2xl border border-brand-100 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
      {options.map((o) => (
        <button
          key={o.key}
          onClick={() => onChange(o.key)}
          className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition ${value === o.key ? "bg-brand-700 text-white" : "text-slate-500 hover:text-brand-700 dark:text-slate-400"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ── HR Approvals Tab (matches standalone Approvals page design) ──────────────

type StatusFilter = "pending" | "approved" | "rejected" | "all";
type TypeFilter = "all" | "vacation" | "excuse" | "letter";
type Item =
  | { kind: "vacation"; at: string; data: VacationRequest }
  | { kind: "excuse"; at: string; data: ExcuseRequest }
  | { kind: "letter"; at: string; data: LetterRequest };

const statusFilters: { key: StatusFilter; label: string }[] = [
  { key: "pending", label: "Waiting" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Declined" },
  { key: "all", label: "All" },
];

const typeFilters: { key: TypeFilter; label: string }[] = [
  { key: "all", label: "All types" },
  { key: "vacation", label: "Leave" },
  { key: "excuse", label: "Excuses" },
  { key: "letter", label: "HR Letters" },
];

function HRApprovalsTab() {
  const identity = useIdentity();
  const canApproveExcuse = hasPermission(identity.employeeRole, "approve_excuse");
  const [vacations, setVacations] = useState<VacationRequest[]>([]);
  const [excuses, setExcuses] = useState<ExcuseRequest[]>([]);
  const [letters, setLetters] = useState<LetterRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [ready, setReady] = useState(false);

  const refreshRef = { current: () => {} };
  refreshRef.current = () => {
    const { vacations: v, letters: l } = loadHRRequests();
    setVacations(v);
    setLetters(l);
    const { excuses: e } = loadRequests();
    setExcuses(e.filter(x => !x.isAutoDeducted));
  };

  useEffect(() => {
    function refresh() { refreshRef.current(); }
    refresh();
    setReady(true);
    const offHR = onHRRequestsChanged(refresh);
    const offReq = onRequestsChanged(refresh);
    return () => { offHR(); offReq(); };
  }, []);

  function handleDecide(id: string, type: "vacation" | "excuse" | "letter", status: "approved" | "rejected", note: string) {
    if (type === "excuse" && !canApproveExcuse) return;
    if (type === "excuse") decide("excuse", id, status, note);
    else decideHR(type, id, status, note);

    // Audit log
    const req = type === "excuse"
      ? excuses.find(e => e.id === id)
      : type === "vacation"
      ? vacations.find(v => v.id === id)
      : letters.find(l => l.id === id);
    if (req) {
      const actionKey = type === "excuse"
        ? (status === "approved" ? "excuse_approved" : "excuse_declined")
        : type === "vacation"
        ? (status === "approved" ? "leave_approved" : "leave_declined")
        : (status === "approved" ? "letter_approved" : "letter_declined");
      const typeLabel = type === "excuse" ? "Excuse request" : type === "vacation" ? "Leave request" : "HR letter request";
      logAuditEvent({
        category: "hr", action: actionKey,
        actorId: identity.employeeId, actorName: identity.employeeName,
        subjectName: req.employeeName,
        description: `${typeLabel} ${status === "approved" ? "approved" : "declined"}: ${req.employeeName}`,
        details: note ? `Note: ${note}` : undefined,
      });
    }
  }

  const allItems: Item[] = [
    ...vacations.map((data) => ({ kind: "vacation" as const, at: data.fromDate, data })),
    ...excuses.map((data) => ({ kind: "excuse" as const, at: data.date, data })),
    ...letters.map((data) => ({ kind: "letter" as const, at: data.submittedAt.slice(0, 10), data })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const items = allItems
    .filter((i) => typeFilter === "all" || i.kind === typeFilter)
    .filter((i) => {
      if (statusFilter === "all") return true;
      return i.data.status === statusFilter;
    });

  const waiting = allItems.filter(i => i.data.status === "pending").length;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-slate-500">
          {ready && waiting > 0 ? `${waiting} request${waiting !== 1 ? "s" : ""} waiting for a decision.` : "Nothing is waiting for a decision."}
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <TabBar options={typeFilters} value={typeFilter} onChange={setTypeFilter} />
        <TabBar options={statusFilters} value={statusFilter} onChange={setStatusFilter} />
      </div>

      {ready && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-brand-100 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No requests here</p>
          <p className="mt-1 text-sm text-slate-500">No requests match this filter.</p>
        </div>
      )}

      {items.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-sm">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-brand-100 dark:border-slate-800 bg-brand-25 dark:bg-slate-800/50">
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Type</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Employee</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Details</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Status</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Date</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-100 dark:divide-slate-800">
              {items.map(item => (
                <ApprovalRow key={`${item.kind}-${item.data.id}`} item={item} onDecide={handleDecide} canDecide={item.kind !== "excuse" || canApproveExcuse} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function fmtTs(iso: string) {
  try { return new Date(iso).toLocaleString("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  catch { return iso; }
}
// ── Detail popup ─────────────────────────────────────────────────────────────
function DetailModal({ item, onClose }: { item: Item; onClose: () => void }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", h); document.body.style.overflow = ""; };
  }, [onClose]);

  const kindLabel = item.kind === "vacation" ? "Leave Request" : item.kind === "excuse" ? "Excuse Request" : "HR Letter Request";
  const kindIcon = item.kind === "vacation" ? <Palmtree className="h-4 w-4" /> : item.kind === "excuse" ? <Clock3 className="h-4 w-4" /> : <FileText className="h-4 w-4" />;

  const rows: [string, string | undefined][] = [];
  rows.push(["Employee", item.data.employeeName]);
  rows.push(["Status", item.data.status === "approved" ? "Approved" : item.data.status === "rejected" ? "Declined" : "Waiting"]);

  if (item.kind === "vacation") {
    const v = item.data as VacationRequest;
    rows.push(["Leave type", v.leaveType]);
    rows.push(["From", fmtWeekdayDate(v.fromDate)]);
    rows.push(["To", fmtWeekdayDate(v.toDate)]);
    rows.push(["Days", String(v.days)]);
    rows.push(["Reason", v.reason]);
    rows.push(["Submitted", fmtTs(v.submittedAt)]);
  } else if (item.kind === "excuse") {
    const e = item.data as ExcuseRequest;
    rows.push(["Date", e.date]);
    rows.push(["Slot", `${e.slot} (${e.hoursUsed ?? 1} hour${(e.hoursUsed ?? 1) !== 1 ? "s" : ""})`]);
    if (e.fromTime) rows.push(["Time", `${e.fromTime}${e.toTime ? ` – ${e.toTime}` : ""}`]);
    rows.push(["Reason", e.reason]);
    if (e.autoApproved) rows.push(["Note", "Auto-approved"]);
    rows.push(["Submitted", fmtTs(e.submittedAt)]);
  } else {
    const l = item.data as LetterRequest;
    if (l.letterType) rows.push(["Letter type", l.letterType]);
    rows.push(["Purpose", l.purpose]);
    rows.push(["Addressed to", l.addressedTo]);
    if (l.neededBy) rows.push(["Needed by", fmtWeekdayDate(l.neededBy)]);
    rows.push(["Submitted", fmtTs(l.submittedAt)]);
  }

  if (item.data.decidedAt) rows.push(["Decided", fmtTs(item.data.decidedAt)]);
  if (item.data.decisionNote) rows.push(["Decision note", item.data.decisionNote]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-brand-100 px-5 py-4 dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-800 dark:text-brand-300">{kindIcon}</span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{kindLabel}</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.data.employeeName}</p>
            </div>
          </div>
          <button onClick={onClose} className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
        </div>
        <dl className="max-h-[50vh] divide-y divide-brand-100 overflow-y-auto dark:divide-slate-700">
          {rows.filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className="grid grid-cols-[100px_1fr] gap-3 px-5 py-2.5">
              <dt className="pt-0.5 text-xs text-slate-500">{k}</dt>
              <dd className="text-sm text-slate-800 dark:text-slate-200">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

// ── Table row with inline approve/decline ────────────────────────────────────
function ApprovalRow({ item, onDecide, canDecide }: {
  item: Item;
  /** False when the role lacks the switch for this request type (excuses: approve_excuse). */
  canDecide: boolean;
  onDecide: (id: string, kind: "vacation" | "excuse" | "letter", status: "approved" | "rejected", note: string) => void;
}) {
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [showDetail, setShowDetail] = useState(false);

  const kindLabel = item.kind === "vacation" ? "Leave" : item.kind === "excuse" ? "Excuse" : "HR Letter";
  // Request kinds use lib/category-palette hues that differ from each other and from the status column.
  const kindColor =
    item.kind === "vacation" ? CATEGORY_PILL.teal :
    item.kind === "excuse"   ? CATEGORY_PILL.blue :
                               CATEGORY_PILL.slate;
  const statusCls =
    item.data.status === "approved" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" :
    item.data.status === "rejected" ? "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300" :
                                      "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300";
  const statusLabel = item.data.status === "approved" ? "Approved" : item.data.status === "rejected" ? "Declined" : "Waiting";

  let details = "";
  let dateStr = "";
  if (item.kind === "vacation") {
    const v = item.data as VacationRequest;
    details = `${v.leaveType ?? "Leave"} · ${v.reason}`;
    dateStr = v.fromDate === v.toDate ? fmtWeekdayDate(v.fromDate) : `${fmtWeekdayDate(v.fromDate)} → ${fmtWeekdayDate(v.toDate)}`;
  } else if (item.kind === "excuse") {
    const e = item.data as ExcuseRequest;
    details = `${e.slot} slot · ${e.reason}`;
    dateStr = `${fmtDateGB(e.date)}${e.fromTime ? ` · ${timeLabel(e.fromTime)}` : ""}`;
  } else {
    const l = item.data as LetterRequest;
    details = `${l.letterType ?? "Letter"} · ${l.purpose}`;
    dateStr = fmtTs(l.submittedAt);
  }

  return (
    <>
      {showDetail && <DetailModal item={item} onClose={() => setShowDetail(false)} />}
      <tr className="group transition hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
        <td className="px-4 py-3">
          <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${kindColor}`}>{kindLabel}</span>
        </td>
        <td className="px-4 py-3">
          <p className="font-semibold text-slate-900 dark:text-white">{item.data.employeeName}</p>
        </td>
        <td className="px-4 py-3">
          <button onClick={() => setShowDetail(true)} className="text-left hover:underline underline-offset-2">
            <p className="text-slate-700 dark:text-slate-200 truncate max-w-[280px] text-brand-700 dark:text-brand-300">{details}</p>
          </button>
          {item.data.decisionNote && <p className="text-[11px] text-slate-400 mt-0.5 italic">Note: {item.data.decisionNote}</p>}
        </td>
        <td className="px-4 py-3">
          <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${statusCls}`}>{statusLabel}</span>
        </td>
        <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">{dateStr}</td>
        <td className="px-4 py-3 text-right">
          {item.data.status === "pending" && !canDecide && (
            <span className="text-xs text-slate-500 dark:text-slate-400">Excuse approval not enabled for your role</span>
          )}
          {item.data.status === "pending" && canDecide && !declining && (
            <div className="flex items-center justify-end gap-1.5">
              <button onClick={() => onDecide(item.data.id, item.kind, "approved", "")}
                className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-800">
                Approve
              </button>
              <button onClick={() => setDeclining(true)}
                className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-900/20">
                Decline
              </button>
            </div>
          )}
        </td>
      </tr>
      {declining && (
        <tr>
          <td colSpan={6} className="px-4 py-3 bg-rose-50/50 dark:bg-rose-900/10">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Reason (optional)</span>
              <input value={note} onChange={e => setNote(e.target.value)} autoFocus placeholder="Why are you declining?"
                className="flex-1 max-w-xs rounded-lg border border-brand-100 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-200" />
              <button onClick={() => { onDecide(item.data.id, item.kind, "rejected", note); setDeclining(false); }}
                className="flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition">
                <X className="h-3 w-3" /> Decline
              </button>
              <button onClick={() => { setDeclining(false); setNote(""); }}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 transition">
                Cancel
              </button>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// ── Main workspace ───────────────────────────────────────────────────────────

// ── New Hires Panel ──────────────────────────────────────────────────────────

type NewHireRow = {
  emp: Employee;
  welcomeUsed: boolean;
  pendingDocs: number;
  totalDocs: number;
};

function NewHiresPanel() {
  const [hires, setHires] = useState<NewHireRow[]>([]);

  useEffect(() => {
    const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    const rows: NewHireRow[] = loadEmployees()
      .filter(e => {
        if (!e.joined && !e.createdAt) return false;
        const joinMs = new Date(e.joined || e.createdAt || "").getTime();
        return !isNaN(joinMs) && now - joinMs < THIRTY_DAYS;
      })
      .map(emp => {
        let pendingDocs = 0, totalDocs = 0;
        try {
          const docs = loadEmployeeDocs(emp.id);
          totalDocs = docs.length;
          pendingDocs = docs.filter(d => d.status === "pending" || d.status === "requested").length;
        } catch { /* ok */ }
        return { emp, welcomeUsed: !!emp.welcomeTokenUsedAt, pendingDocs, totalDocs };
      })
      .sort((a, b) => (b.emp.joined || b.emp.createdAt || "").localeCompare(a.emp.joined || a.emp.createdAt || ""));

    setHires(rows);
  }, []);

  if (hires.length === 0) return null;

  return (
    <div className="mb-6 rounded-2xl border border-teal-200 bg-teal-50/60 p-4 dark:border-teal-800 dark:bg-teal-950/20">
      <div className="mb-3 flex items-center gap-2">
        <UserPlus className="h-4 w-4 text-teal-700 dark:text-teal-400" />
        <h3 className="text-sm font-bold text-teal-900 dark:text-teal-100">New Hires — Last 30 Days</h3>
        <span className="ml-auto rounded-full bg-teal-100 px-2 py-0.5 text-xs font-semibold text-teal-700 dark:bg-teal-900/50 dark:text-teal-300">{hires.length}</span>
      </div>
      <div className="space-y-2">
        {hires.map(({ emp, welcomeUsed, pendingDocs, totalDocs }) => (
          <div key={emp.id} className="flex items-center gap-3 rounded-xl border border-teal-100 bg-white px-3 py-2 dark:border-teal-900 dark:bg-slate-900/60">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{emp.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{emp.role}{emp.department ? ` · ${emp.department}` : ""}</p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              {welcomeUsed ? (
                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Logged in
                </span>
              ) : (
                <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <AlertCircle className="h-3.5 w-3.5" /> Not yet
                </span>
              )}
              <span className="text-slate-300 dark:text-slate-600">|</span>
              {pendingDocs > 0 ? (
                <span className="font-semibold text-rose-600 dark:text-rose-400">{pendingDocs}/{totalDocs} docs</span>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">{totalDocs} docs ✓</span>
              )}
            </div>
            <a
              href={`/profile?employeeId=${emp.id}`}
              className="flex items-center gap-1 rounded-lg border border-teal-200 px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 dark:border-teal-800 dark:text-teal-400 dark:hover:bg-teal-900/40"
            >
              <LinkIcon className="h-3 w-3" /> View
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HRWorkspace() {
  const [tab, setTab] = useState<HRTab>("employees");

  // Honor ?tab=<key> on first mount so other pages (and redirected routes) can land on a specific tab.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const q = new URLSearchParams(window.location.search).get("tab");
    if (q && TABS.some(t => t.key === q)) setTab(q as HRTab);
  }, []);

  return (
    <div>
      {/* Tab bar */}
      <div className="mb-6 flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-brand-100 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900 w-fit">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${tab === key ? "bg-brand-700 text-white shadow-sm" : "text-slate-500 hover:text-brand-700 dark:text-slate-400"}`}>
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === "employees"       && <><NewHiresPanel /><HRProfilesTab /></>}
      {tab === "office-schedule" && <OfficeScheduleTab />}
      {tab === "holidays"        && <HolidaysTab />}
      {tab === "announcements"   && <div className="rounded-2xl border border-brand-100 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"><AnnouncementsWorkspace /></div>}
      {tab === "recruitment"     && <JobApplicationsWorkspace />}
      {tab === "approvals"       && <HRApprovalsTab />}
    </div>
  );
}
