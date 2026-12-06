"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Briefcase, Calendar, Check, ChevronLeft,
  ClipboardList, Clock, Copy, Download, Eye, EyeOff, FileText, GraduationCap,
  Link2, Lock, LockOpen, Mail, MoreHorizontal, Pencil, Phone, Plus, Search, Send, ShieldCheck, Trash2, User, UserCheck, UserPlus, X,
  AlertTriangle, BookOpen, CheckCircle, CheckCircle2, XCircle,
} from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { WAIcon } from "@/components/ui/wa-icon";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { loadEmployees, addEmployee, generateEmployeeCode, generateWelcomeToken, ROLES_LIST, DEPARTMENTS_LIST, STATUS_LIST } from "@/lib/employees-store";
import { getAppBaseUrl } from "@/lib/app-base-url";
import { buildWelcomeMessage } from "@/lib/welcome-message";
import { prefillDocsFromApplication, requestDoc, loadEmployeeDocs } from "@/lib/employee-documents-store";
import { loadOffice } from "@/lib/office-location";
import { addDaysISO, addMonthsISO, avatarBg, friendlyDate, nameInitials, timeLabel, todayISO } from "@/lib/format";
import { logAuditEvent } from "@/lib/audit-log";
import {
  loadApplications, loadLinks, onApplicationsChanged,
  createLink, updateLink, deactivateLink, reactivateLink, deleteLink,
  updateApplicationStatus, approveForInterview, addInterview,
  completeInterview, rescheduleInterview, cancelInterview, recordNotAttended,
  reactivateApplication, addExam, completeExam, acceptApplication,
  rejectApplication, setScreeningScore, markContractSigned,
  updateManagerNotes, deleteApplication, logCandidateComm,
  applicationStats, unlockExam, updateExamSettings, setLinkedEmployee, examLockEnabled, examAllowedExits, EXAM_VIOLATION_LABELS,
  type JobApplication, type ApplicationLink, type ApplicationStatus, type Exam, type CommLogEntry,
} from "@/lib/job-applications-store";
import { InlineConfirm } from "@/components/ui/inline-confirm";
import { CATEGORY_PILL } from "@/lib/category-palette";

// ── Status badge colors ──────────────────────────────────────────────────────

// Each pipeline stage gets its own hue (lib/category-palette) so neighbouring stages stay distinct.
const STATUS_COLORS: Record<ApplicationStatus, string> = {
  "New": CATEGORY_PILL.blue,
  "Under Review": CATEGORY_PILL.amber,
  "Interview Scheduled": CATEGORY_PILL.teal,
  "Interview Done": CATEGORY_PILL.slate,
  "Second Interview": CATEGORY_PILL.orange,
  "Exam Scheduled": CATEGORY_PILL.cyan,
  "Accepted": CATEGORY_PILL.green,
  "Rejected": CATEGORY_PILL.rose,
};

const ALL_STATUSES: ApplicationStatus[] = [
  "New", "Under Review", "Interview Scheduled", "Interview Done",
  "Second Interview", "Exam Scheduled", "Accepted", "Rejected",
];

// ── Main workspace ───────────────────────────────────────────────────────────

export function JobApplicationsWorkspace() {
  const { employeeId, employeeName, employeeRole } = useIdentity();
  const [apps, setApps] = useState<JobApplication[]>([]);
  const [links, setLinks] = useState<ApplicationLink[]>([]);
  const [tab, setTab] = useState<"applications" | "links">("applications");
  const [selectedApp, setSelectedApp] = useState<JobApplication | null>(null);
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "All">("All");
  const [positionFilter, setPositionFilter] = useState<string>("All");
  const [search, setSearch] = useState("");

  const reload = useCallback(() => {
    setApps(loadApplications());
    setLinks(loadLinks());
  }, []);

  useEffect(() => { reload(); return onApplicationsChanged(reload); }, [reload]);

  // Deep link (command palette): /hr?tab=recruitment&application=<id> opens that application once.
  const deepLinkHandled = useRef(false);
  useEffect(() => {
    if (deepLinkHandled.current || apps.length === 0) return;
    const id = new URLSearchParams(window.location.search).get("application");
    deepLinkHandled.current = true;
    const target = id ? apps.find(a => a.id === id) : undefined;
    if (target) setSelectedApp(target);
  }, [apps]);

  // Keep selected app in sync
  useEffect(() => {
    if (selectedApp) {
      const fresh = apps.find(a => a.id === selectedApp.id);
      if (fresh) setSelectedApp(fresh);
      else setSelectedApp(null);
    }
  }, [apps, selectedApp?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const positions = useMemo(() => {
    const titles = Array.from(new Set(apps.map(a => a.jobTitle).filter(Boolean)));
    return titles.sort();
  }, [apps]);

  const filtered = useMemo(() => {
    let list = apps;
    if (statusFilter !== "All") list = list.filter(a => a.status === statusFilter);
    if (positionFilter !== "All") list = list.filter(a => a.jobTitle === positionFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(a =>
        a.fullName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.phone.includes(q) ||
        a.jobTitle.toLowerCase().includes(q)
      );
    }
    return list.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  }, [apps, statusFilter, positionFilter, search]);

  const stats = useMemo(() => applicationStats(apps), [apps]);

  if (selectedApp) {
    return <ApplicationDetail app={selectedApp} onBack={() => setSelectedApp(null)} employeeId={employeeId} employeeName={employeeName} employeeRole={employeeRole} />;
  }

  return (
    <div className="space-y-6">
      {/* Stats tiles */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {([
          ["Total", stats.total, "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"],
          ["New", stats.new, STATUS_COLORS["New"]],
          ["Review", stats.underReview, STATUS_COLORS["Under Review"]],
          ["Interview", stats.interviewScheduled, STATUS_COLORS["Interview Scheduled"]],
          ["IV Done", stats.interviewDone, STATUS_COLORS["Interview Done"]],
          ["Exam", stats.examScheduled, STATUS_COLORS["Exam Scheduled"]],
          ["Accepted", stats.accepted, STATUS_COLORS["Accepted"]],
          ["Rejected", stats.rejected, STATUS_COLORS["Rejected"]],
        ] as [string, number, string][]).map(([label, count, cls]) => (
          <div key={label} className={`rounded-xl ${cls} px-3 py-2.5 text-center`}>
            <div className="text-lg font-bold">{count}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wide opacity-70">{label}</div>
          </div>
        ))}
      </div>

      {/* Tab bar */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        {(["applications", "links"] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-sm font-semibold capitalize transition ${tab === t ? "border-b-2 border-brand-700 text-brand-700" : "text-slate-500 hover:text-slate-700"}`}>
            {t === "applications" ? `Applications (${apps.length})` : `Links (${links.length})`}
          </button>
        ))}
      </div>

      {tab === "applications" ? (
        <ApplicationsTab
          apps={filtered}
          statusFilter={statusFilter}
          onStatusFilter={setStatusFilter}
          positionFilter={positionFilter}
          onPositionFilter={setPositionFilter}
          positions={positions}
          search={search}
          onSearch={setSearch}
          onSelect={setSelectedApp}
        />
      ) : (
        <LinksTab links={links} employeeId={employeeId} employeeName={employeeName} onReload={reload} />
      )}
    </div>
  );
}

// ── CV Screening stars ───────────────────────────────────────────────────────

function ScreeningStars({ appId, score, decision }: {
  appId: string;
  score?: number;
  decision?: "pass" | "hold" | "reject";
}) {
  const [hover, setHover] = useState(0);
  const DECISION_COLORS = { pass: "text-emerald-600", hold: "text-amber-500", reject: "text-rose-500" };
  const decisionLabel = decision ? { pass: "Pass", hold: "Hold", reject: "Reject" }[decision] : null;
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map(s => (
        <button
          key={s}
          type="button"
          onMouseEnter={() => setHover(s)}
          onMouseLeave={() => setHover(0)}
          onClick={() => {
            const dec: "pass" | "hold" | "reject" = s >= 4 ? "pass" : s >= 2 ? "hold" : "reject";
            setScreeningScore(appId, s, dec);
          }}
          className={`text-base leading-none transition ${(hover || score || 0) >= s ? "text-amber-400" : "text-slate-200 hover:text-amber-300"}`}
          title={`Rate ${s}/5`}
        >★</button>
      ))}
      {decisionLabel && (
        <span className={`ml-1 text-[10px] font-bold ${DECISION_COLORS[decision!]}`}>{decisionLabel}</span>
      )}
    </div>
  );
}

// ── Applications list ────────────────────────────────────────────────────────

function ApplicationsTab({
  apps, statusFilter, onStatusFilter, positionFilter, onPositionFilter, positions, search, onSearch, onSelect,
}: {
  apps: JobApplication[];
  statusFilter: ApplicationStatus | "All";
  onStatusFilter: (s: ApplicationStatus | "All") => void;
  positionFilter: string;
  onPositionFilter: (p: string) => void;
  positions: string[];
  search: string;
  onSearch: (s: string) => void;
  onSelect: (a: JobApplication) => void;
}) {
  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20"
            placeholder="Search by name, email, phone, or job title..."
            value={search}
            onChange={e => onSearch(e.target.value)}
          />
        </div>
        {positions.length > 1 && (
          <select
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700"
            value={positionFilter}
            onChange={e => onPositionFilter(e.target.value)}
          >
            <option value="All">All Positions</option>
            {positions.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        )}
        <select
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700"
          value={statusFilter}
          onChange={e => onStatusFilter(e.target.value as ApplicationStatus | "All")}
        >
          <option value="All">All Statuses</option>
          {ALL_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Table */}
      {apps.length === 0 ? (
        <div className="rounded-xl bg-white py-16 text-center shadow-sm">
          <ClipboardList className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-500">No applications found</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Applicant</th>
                <th className="px-4 py-3">Position</th>
                <th className="px-4 py-3">Experience</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">CV Score</th>
                <th className="px-4 py-3">Applied</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {apps.map(app => (
                <tr key={app.id} className="border-b border-slate-50 transition hover:bg-slate-50 cursor-pointer" onClick={() => onSelect(app)}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {app.photoData ? (
                        <img src={app.photoData} alt="" className="h-9 w-9 rounded-full object-cover" />
                      ) : (
                        <div className="grid h-9 w-9 place-items-center rounded-full bg-slate-100">
                          <User className="h-4 w-4 text-slate-400" />
                        </div>
                      )}
                      <div>
                        <div className="font-semibold text-slate-900">{app.fullName}</div>
                        <div className="text-[11px] text-slate-400">{app.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{app.jobTitle}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {app.yearsOfExperience === "Fresh" ? "Fresh" : `${app.yearsOfExperience} yr${app.yearsOfExperience === 1 ? "" : "s"}`}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_COLORS[app.status]}`}>
                      {app.status}
                    </span>
                  </td>
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <ScreeningStars appId={app.id} score={app.screeningScore} decision={app.screeningDecision} />
                  </td>
                  <td className="px-4 py-3 text-slate-500 text-xs">{friendlyDate(app.submittedAt.slice(0, 10))}</td>
                  <td className="px-4 py-3 text-center">
                    <button onClick={e => { e.stopPropagation(); onSelect(app); }} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-700">
                      <Eye className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Links management ─────────────────────────────────────────────────────────

function LinksTab({ links, employeeId, employeeName, onReload }: {
  links: ApplicationLink[];
  employeeId: string;
  employeeName: string;
  onReload: () => void;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [confirmDeleteToken, setConfirmDeleteToken] = useState<string | null>(null);
  const [editingLink, setEditingLink] = useState<ApplicationLink | null>(null);
  const [title, setTitle] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [maxSub, setMaxSub] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  // Edit link
  const [editTitle, setEditTitle] = useState("");
  const [editExpiryDate, setEditExpiryDate] = useState("");
  const [editMaxSub, setEditMaxSub] = useState("");

  function openEdit(link: ApplicationLink) {
    setEditingLink(link);
    setEditTitle(link.jobTitle);
    setEditExpiryDate(link.expiresAt ? link.expiresAt.slice(0, 10) : "");
    setEditMaxSub(link.maxSubmissions?.toString() ?? "");
  }

  function handleSaveEdit() {
    if (!editingLink || !editTitle.trim()) return;
    const expiresAt = editExpiryDate ? new Date(editExpiryDate + "T23:59:59").toISOString() : null;
    const max = editMaxSub ? parseInt(editMaxSub) : null;
    updateLink(editingLink.token, {
      jobTitle: editTitle.trim(),
      expiresAt,
      maxSubmissions: max && max > 0 ? max : null,
    });
    setEditingLink(null);
    onReload();
  }

  function handleCreate() {
    if (!title.trim()) return;
    const expiresAt = expiryDate ? new Date(expiryDate + "T23:59:59").toISOString() : null;
    const max = maxSub ? parseInt(maxSub) : null;
    createLink(title.trim(), employeeId, employeeName, expiresAt, max && max > 0 ? max : null);
    setTitle("");
    setExpiryDate("");
    setMaxSub("");
    setShowCreate(false);
    onReload();
  }

  function copyLink(token: string) {
    const url = `${window.location.origin}/apply/${token}`;
    navigator.clipboard.writeText(url);
    setCopied(token);
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">Create shareable links for job applicants.</p>
        <button onClick={() => setShowCreate(true)} className="flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800">
          <Plus className="h-3.5 w-3.5" /> New Link
        </button>
      </div>

      {/* Create modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Create Application Link</h3>
              <button onClick={() => setShowCreate(false)} className="rounded-lg p-1 hover:bg-slate-100"><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Job Title *</label>
                <input className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Sales Broker" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Expires On <span className="text-slate-400 font-normal">(leave blank = never)</span></label>
                <input type="date" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={expiryDate} onChange={e => setExpiryDate(e.target.value)} min={todayISO()} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Max Submissions</label>
                <input type="number" min={1} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={maxSub} onChange={e => setMaxSub(e.target.value)} placeholder="Unlimited" />
              </div>
              <button onClick={handleCreate} disabled={!title.trim()} className="w-full rounded-xl bg-brand-700 py-2.5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50">
                Create Link
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit modal */}
      {editingLink && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Edit Application Link</h3>
              <button onClick={() => setEditingLink(null)} className="rounded-lg p-1 hover:bg-slate-100"><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Job Title *</label>
                <input className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={editTitle} onChange={e => setEditTitle(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Expires On <span className="text-slate-400 font-normal">(leave blank = never)</span></label>
                <input type="date" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={editExpiryDate} onChange={e => setEditExpiryDate(e.target.value)} min={todayISO()} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Max Submissions</label>
                <input type="number" min={1} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={editMaxSub} onChange={e => setEditMaxSub(e.target.value)} placeholder="Unlimited" />
                <p className="mt-1 text-[11px] text-slate-400">Leave empty for unlimited submissions</p>
              </div>
              <button onClick={handleSaveEdit} disabled={!editTitle.trim()} className="w-full rounded-xl bg-brand-700 py-2.5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50">
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Links list */}
      {links.length === 0 ? (
        <div className="rounded-xl bg-white py-16 text-center shadow-sm">
          <Link2 className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-500">No application links yet</p>
          <p className="text-xs text-slate-400 mt-1">Create a link to start collecting applications.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <PrototypeLinkNote />
          {links.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map(link => {
            const now = new Date();
            const expired = link.expiresAt && new Date(link.expiresAt) < now;
            const expiringSoon = link.active && !expired && link.expiresAt && (new Date(link.expiresAt).getTime() - now.getTime()) < 2 * 86400000;
            const appCount = loadApplications().filter(a => a.linkToken === link.token).length;
            return (
              <div key={link.token} className={`rounded-xl bg-white p-4 shadow-sm ${!link.active || expired ? "opacity-60" : ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-semibold text-slate-900">{link.jobTitle}</h4>
                      {!link.active && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">INACTIVE</span>}
                      {expired && link.active && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-600">EXPIRED</span>}
                      {expiringSoon && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-600">EXPIRES SOON</span>}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Created by {link.createdByName} · {friendlyDate(link.createdAt.slice(0, 10))}
                      {link.expiresAt && ` · Expires ${friendlyDate(link.expiresAt.slice(0, 10))}`}
                      {link.maxSubmissions && ` · Max ${link.maxSubmissions} submissions`}
                    </p>
                    <p className="mt-1 text-xs font-medium text-slate-600">{appCount} application{appCount !== 1 ? "s" : ""} received</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => openEdit(link)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-700" title="Edit link">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => copyLink(link.token)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-700" title="Copy link">
                      {copied === link.token ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                    </button>
                    {link.active ? (
                      <button onClick={() => { deactivateLink(link.token); onReload(); }} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-500" title="Deactivate">
                        <XCircle className="h-4 w-4" />
                      </button>
                    ) : (
                      <button onClick={() => { reactivateLink(link.token); onReload(); }} className="rounded-lg p-2 text-slate-400 hover:bg-emerald-50 hover:text-emerald-500" title="Reactivate">
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                    )}
                    <button onClick={() => setConfirmDeleteToken(link.token)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-500" title="Delete">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {confirmDeleteToken === link.token && (
                  <InlineConfirm
                    className="mt-3"
                    message="Delete this link? Applications already received will not be deleted."
                    confirmLabel="Delete"
                    onConfirm={() => { deleteLink(link.token); setConfirmDeleteToken(null); onReload(); }}
                    onCancel={() => setConfirmDeleteToken(null)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Shared detail-view styles ────────────────────────────────────────────────

const CARD = "rounded-xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-brand-950";
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/40 focus-visible:ring-offset-2 dark:focus-visible:ring-brand-300/40 dark:focus-visible:ring-offset-brand-950";
const BTN = `inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${FOCUS}`;
const BTN_VARIANTS = {
  primary: "bg-brand-700 text-white hover:bg-brand-800 dark:bg-brand-300 dark:text-brand-950 dark:hover:bg-brand-200",
  secondary: "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-transparent dark:text-slate-200 dark:hover:bg-slate-800",
  success: "bg-emerald-600 text-white hover:bg-emerald-700",
  danger: "border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 dark:border-rose-500/40 dark:bg-transparent dark:text-rose-300 dark:hover:bg-rose-500/10",
} as const;

type DetailAction = {
  key: string;
  label: string;
  icon: typeof Calendar;
  variant: keyof typeof BTN_VARIANTS;
  onClick: () => void;
};

function fmtMonth(value: string): string {
  if (!value) return "";
  const [y, m] = value.split("-").map(Number);
  if (!y || !m) return value;
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

function fmtBirthDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  if (now < new Date(now.getFullYear(), d.getMonth(), d.getDate())) age--;
  return `${d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })} (${age} yrs)`;
}

// Candidates type local Egyptian numbers (01xxxxxxxxx); wa.me needs the international form (201xxxxxxxxx).
function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return `20${digits.slice(1)}`;
  return digits;
}

function interviewInviteUrl(app: JobApplication, date: string, time: string, round: number): string {
  const d = new Date(`${date}T${time}`);
  const dateStr = d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const timeStr = timeLabel(time);
  const roundLabel = round > 1 ? ` (Round ${round})` : "";
  const officeName = loadOffice().name;
  const text = [
    `Dear ${app.fullName.split(" ")[0]},`,
    "",
    `We are pleased to invite you for an interview${roundLabel} for the ${app.jobTitle} position at B Investment.`,
    "",
    `📅 Date: ${dateStr}`,
    `🕐 Time: ${timeStr}`,
    `📍 Location: ${officeName}`,
    "",
    "Please confirm your attendance by replying to this message.",
    "",
    "Best regards,",
    "B Investment HR Team",
  ].join("\n");
  return `https://api.whatsapp.com/send?phone=${whatsappNumber(app.phone)}&text=${encodeURIComponent(text)}`;
}

function examInviteUrl(app: JobApplication, exam: Exam): string {
  const when = new Date(exam.scheduledAt);
  const text = [
    `Hello ${app.fullName.split(" ")[0]},`,
    "",
    `You're invited to complete the "${exam.title}" assessment for the ${app.jobTitle} position.`,
    "",
    `Date: ${when.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`,
    `Time: ${timeLabel(exam.scheduledAt.slice(11, 16))}`,
    `Link: ${window.location.origin}/exam/${exam.token}`,
    "",
    "Please open the link and verify your identity with the same email or phone number you used in your application.",
  ].join("\n");
  return `https://wa.me/${whatsappNumber(app.phone)}?text=${encodeURIComponent(text)}`;
}

function dataUrlSize(dataUrl: string): string {
  const bytes = Math.round((dataUrl.length - dataUrl.indexOf(",") - 1) * 0.75);
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function useEscape(active: boolean, onEscape: () => void) {
  useEffect(() => {
    if (!active) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onEscape(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [active, onEscape]);
}

// ── Application detail ───────────────────────────────────────────────────────

function ApplicationDetail({ app, onBack, employeeName }: {
  app: JobApplication;
  onBack: () => void;
  employeeId: string;
  employeeName: string;
  employeeRole: string;
}) {
  const identity = useIdentity();
  const [activeTab, setActiveTab] = useState<"info" | "interviews" | "exams" | "notes" | "comms">("info");
  const [showSchedule, setShowSchedule] = useState(false);
  const [showExam, setShowExam] = useState(false);
  const [showDecision, setShowDecision] = useState<"accept" | "reject" | null>(null);
  const [showOnboard, setShowOnboard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notes, setNotes] = useState(app.managerNotes);
  const [notesSaved, setNotesSaved] = useState(false);
  const employees = useMemo(() => loadEmployees(), []);

  function saveNotes() {
    updateManagerNotes(app.id, notes);
    setNotesSaved(true);
    setTimeout(() => setNotesSaved(false), 2000);
  }

  const canScheduleInterview = !app.approvalRequired || app.approvedBy;

  const actions: DetailAction[] = [];
  if (app.status === "New") actions.push({ key: "review", label: "Mark Under Review", icon: Eye, variant: "secondary", onClick: () => {
    updateApplicationStatus(app.id, "Under Review");
    logAuditEvent({ category: "recruitment", action: "application_status_changed", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Application moved to Under Review`, details: `${app.fullName} · ${app.jobTitle}` });
  }});
  if (app.approvalRequired && !app.approvedBy) actions.push({ key: "approve", label: "Approve for Interview", icon: UserCheck, variant: "primary", onClick: () => approveForInterview(app.id, employeeName) });
  if (canScheduleInterview && app.interviews.length === 0 && app.status !== "Rejected") actions.push({ key: "interview", label: "Schedule Interview", icon: Calendar, variant: "primary", onClick: () => setShowSchedule(true) });
  if (app.status !== "New" && app.status !== "Rejected") actions.push({ key: "exam", label: "Schedule Exam", icon: BookOpen, variant: "secondary", onClick: () => setShowExam(true) });
  if (app.status !== "Accepted" && app.status !== "Rejected" && app.status !== "New") {
    actions.push({ key: "accept", label: "Accept", icon: CheckCircle2, variant: "success", onClick: () => setShowDecision("accept") });
    actions.push({ key: "reject", label: "Reject", icon: XCircle, variant: "danger", onClick: () => setShowDecision("reject") });
  }
  if (app.status === "Rejected") {
    actions.push({ key: "reactivate", label: "Reactivate", icon: CheckCircle, variant: "secondary", onClick: () => {
      reactivateApplication(app.id, employeeName);
      logAuditEvent({ category: "recruitment", action: "application_reactivated", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: "Application reactivated — moved back to Under Review", details: app.jobTitle });
    }});
  }
  const deleteItem = { key: "delete", label: "Delete application", icon: Trash2, danger: true, onClick: () => setConfirmDelete(true) };

  const tabs = [
    { key: "info" as const, label: "Profile" },
    { key: "interviews" as const, label: "Interviews", count: app.interviews.length },
    { key: "exams" as const, label: "Exams", count: app.exams.length },
    { key: "notes" as const, label: "Notes" },
    { key: "comms" as const, label: "Comms", count: (app.commLog ?? []).length || undefined },
  ];

  return (
    <div className="space-y-5 pb-24 sm:pb-0">
      <DetailHeader app={app} onBack={onBack} actions={actions} deleteItem={deleteItem} />

      {/* Tabs */}
      <div role="tablist" aria-label="Application sections" className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        {tabs.map(t => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.key)}
              className={`-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition ${FOCUS} ${active
                ? "border-brand-700 text-brand-700 dark:border-brand-300 dark:text-brand-300"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"}`}
            >
              {t.label}
              {t.count !== undefined && (
                <span className={`min-w-[20px] rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold leading-none ${active
                  ? "bg-brand-700 text-white dark:bg-brand-300 dark:text-brand-950"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Onboarding banner — shown on Accepted candidates until an employee profile is created. */}
      {app.status === "Accepted" && !app.linkedEmployeeId && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/40 dark:bg-emerald-950/30">
          <div className="flex items-start gap-3">
            <UserPlus className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300" />
            <div>
              <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">Ready to onboard</p>
              <p className="mt-0.5 text-[13px] text-emerald-900/80 dark:text-emerald-200/80">Create an employee profile for {app.fullName} so they appear in HR, payroll and attendance.</p>
            </div>
          </div>
          <button onClick={() => setShowOnboard(true)} className="flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700/90">
            <UserPlus className="h-3.5 w-3.5" /> Create Employee Profile
          </button>
        </div>
      )}
      {app.status === "Accepted" && app.linkedEmployeeId && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm dark:border-emerald-900/40 dark:bg-emerald-950/30">
          <CheckCircle className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
          <span className="font-semibold text-emerald-900 dark:text-emerald-100">Onboarded</span>
          <span className="text-emerald-900/80 dark:text-emerald-200/80">· {app.linkedEmployeeCode ?? app.linkedEmployeeId}</span>
        </div>
      )}

      {activeTab === "info" && <ProfileTab app={app} />}
      {activeTab === "interviews" && <InterviewsTab app={app} employeeName={employeeName} />}
      {activeTab === "exams" && <ExamsTab app={app} />}
      {activeTab === "comms" && <CommsTab app={app} />}
      {activeTab === "notes" && (
        <div className={`${CARD} p-5 sm:p-6`}>
          <label htmlFor="manager-notes" className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-100">Internal notes</label>
          <textarea
            id="manager-notes"
            className="w-full min-h-[160px] resize-y rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-transparent dark:text-slate-100"
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="Internal notes about this applicant..."
          />
          <div className="mt-3 flex items-center gap-2">
            <button onClick={saveNotes} className={`${BTN} ${BTN_VARIANTS.primary}`}>Save Notes</button>
            {notesSaved && <span className="text-sm font-medium text-emerald-600">✓ Saved</span>}
          </div>
        </div>
      )}

      {/* Mobile action bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 border-t border-slate-200 bg-white/95 p-3 pr-[88px] backdrop-blur sm:hidden dark:border-slate-800 dark:bg-brand-950/95">
        {actions[0] ? (
          <button onClick={actions[0].onClick} className={`${BTN} ${BTN_VARIANTS[actions[0].variant]} flex-1`}>
            {(() => { const Icon = actions[0].icon; return <Icon className="h-4 w-4" />; })()}
            {actions[0].label}
          </button>
        ) : <span className="flex-1" />}
        <OverflowMenu placement="up" items={[...actions.slice(1).map(a => ({ key: a.key, label: a.label, icon: a.icon, onClick: a.onClick })), deleteItem]} />
      </div>

      {showSchedule && (
        <ScheduleInterviewModal app={app} employees={employees} onClose={() => setShowSchedule(false)} />
      )}
      {showExam && (
        <ScheduleExamModal app={app} onClose={() => setShowExam(false)} />
      )}
      {showDecision && (
        <DecisionModal
          type={showDecision}
          appId={app.id}
          applicantName={app.fullName}
          appPhone={app.phone}
          appStartDate={app.startDate}
          onClose={() => setShowDecision(null)}
          onAccepted={() => { if (!app.linkedEmployeeId) setShowOnboard(true); }}
        />
      )}
      {showOnboard && (
        <OnboardEmployeeModal app={app} onClose={() => setShowOnboard(false)} />
      )}
      {confirmDelete && (
        <ConfirmDialog
          title="Delete this application?"
          message={`${app.fullName}'s application, interviews, exams and notes will be permanently removed. This cannot be undone.`}
          confirmLabel="Delete"
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => { deleteApplication(app.id); onBack(); }}
        />
      )}
    </div>
  );
}

// ── Detail header ────────────────────────────────────────────────────────────

function DetailHeader({ app, onBack, actions, deleteItem }: {
  app: JobApplication;
  onBack: () => void;
  actions: DetailAction[];
  deleteItem: MenuItem;
}) {
  const [photoOpen, setPhotoOpen] = useState(false);
  const closePhoto = useCallback(() => setPhotoOpen(false), []);

  return (
    <>
    {photoOpen && app.photoData && (
      <Lightbox
        preview={{ src: app.photoData, title: `${app.fullName} — photo`, filename: `${app.fullName.replace(/\s+/g, "_")}_photo` }}
        onClose={closePhoto}
      />
    )}
    <header className={`${CARD} sticky top-16 z-20 p-4 sm:p-5`}>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-start">
        <div className="order-1 min-w-0">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          <button onClick={onBack} aria-label="Back to applications" className={`mt-1 shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200 ${FOCUS}`}>
            <ChevronLeft className="h-5 w-5" />
          </button>
          {app.photoData ? (
            <button
              onClick={() => setPhotoOpen(true)}
              aria-label="View candidate photo full size"
              title="View photo"
              className={`group relative shrink-0 rounded-2xl ${FOCUS}`}
            >
              <img src={app.photoData} alt={`Photo of ${app.fullName}`} className="h-16 w-16 rounded-2xl object-cover ring-1 ring-slate-200 dark:ring-slate-700" />
              <span className="absolute inset-0 grid place-items-center rounded-2xl bg-slate-900/0 transition group-hover:bg-slate-900/35">
                <Eye className="h-4 w-4 text-white opacity-0 transition group-hover:opacity-100" />
              </span>
            </button>
          ) : (
            <div className={`grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-xl font-bold ${avatarBg(app.fullName)}`} aria-hidden="true">
              {nameInitials(app.fullName)}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">{app.fullName}</h2>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_COLORS[app.status]}`}>{app.status}</span>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {app.jobTitle}
              <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
              Applied {friendlyDate(app.submittedAt.slice(0, 10))}
              {app.howDidYouHear && <><span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>via {app.howDidYouHear}</>}
            </p>
            {app.approvedBy && !app.approvalRequired && (
              <p className="mt-1 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <Check className="h-3.5 w-3.5 text-emerald-600" /> Approved by {app.approvedBy}
              </p>
            )}
            {(() => {
              const done = app.exams.filter(e => e.completedAt);
              if (!done.length) return null;
              const latest = done[done.length - 1];
              const passed = latest.score ? true : false;
              void passed;
              return (
                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                  {done.map(e => (
                    <span key={e.id} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                      e.score ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                               : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    }`}>
                      <ClipboardList className="h-3 w-3" />
                      {e.title}{e.score ? ` · ${e.score}` : " · Pending"}
                    </span>
                  ))}
                </p>
              );
            })()}
          </div>
        </div>
        </div>

        <div className="order-2 flex flex-wrap gap-2 sm:pl-[52px] xl:order-3 xl:col-span-2">
          {app.email && (
            <ContactChip
              icon={Mail}
              value={app.email}
              href={`mailto:${app.email}`}
              kind="email"
              action={{
                href: `mailto:${app.email}?subject=${encodeURIComponent(`Your application for ${app.jobTitle}`)}&body=${encodeURIComponent(`Dear ${app.fullName.split(" ")[0]},\n\n`)}`,
                label: `Send email to ${app.fullName}`,
                icon: <Send className="h-3.5 w-3.5" />,
                className: "text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-800",
              }}
            />
          )}
          {app.phone && (
            <ContactChip
              icon={Phone}
              value={app.phone}
              href={`tel:${app.phone.replace(/[^\d+]/g, "")}`}
              kind="phone number"
              action={{
                href: `https://wa.me/${whatsappNumber(app.phone)}?text=${encodeURIComponent(`Hello ${app.fullName.split(" ")[0]}, this is the hiring team regarding your application for the ${app.jobTitle} position.`)}`,
                label: `Message ${app.fullName} on WhatsApp`,
                icon: <WAIcon className="h-4 w-4" />,
                className: "text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10",
                external: true,
              }}
            />
          )}
        </div>

        <div className="order-3 hidden flex-wrap items-center gap-2 sm:flex sm:pl-[52px] xl:order-2 xl:flex-nowrap xl:pl-0">
          {actions.map(a => (
            <button key={a.key} onClick={a.onClick} className={`${BTN} ${BTN_VARIANTS[a.variant]}`}>
              <a.icon className="h-4 w-4" /> {a.label}
            </button>
          ))}
          <OverflowMenu placement="down" items={[deleteItem]} />
        </div>
      </div>
    </header>
    </>
  );
}

type ChipAction = { href: string; label: string; icon: React.ReactNode; className: string; external?: boolean };

function ContactChip({ icon: Icon, value, href, kind, action }: { icon: typeof Mail; value: string; href: string; kind: string; action?: ChipAction }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard?.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }).catch(() => {});
  }
  return (
    <div className="inline-flex max-w-full items-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-sm dark:border-slate-700 dark:bg-slate-900">
      <a href={href} className={`flex min-w-0 items-center gap-1.5 px-2.5 py-1.5 text-slate-700 hover:text-brand-700 dark:text-slate-200 dark:hover:text-brand-300 ${FOCUS}`}>
        <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span className="truncate">{value}</span>
      </a>
      <button onClick={copy} aria-label={`Copy ${kind}`} title={`Copy ${kind}`} className={`border-l border-slate-200 px-2 py-1.5 text-slate-400 hover:bg-white hover:text-slate-700 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 ${FOCUS}`}>
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
      {action && (
        <a
          href={action.href}
          aria-label={action.label}
          title={action.label}
          {...(action.external ? { target: "_blank", rel: "noreferrer" } : {})}
          className={`grid self-stretch place-items-center border-l border-slate-200 px-2.5 transition dark:border-slate-700 ${action.className} ${FOCUS}`}
        >
          {action.icon}
        </a>
      )}
    </div>
  );
}

type MenuItem = { key: string; label: string; icon: typeof Calendar; onClick: () => void; danger?: boolean };

function OverflowMenu({ items, placement }: { items: MenuItem[]; placement: "up" | "down" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useEscape(open, close);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        className={`${BTN} ${BTN_VARIANTS.secondary} px-2.5`}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open && (
        <div role="menu" className={`absolute right-0 z-50 min-w-[200px] overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-brand-950 ${placement === "up" ? "bottom-full mb-2" : "top-full mt-2"}`}>
          {items.map(item => (
            <button
              key={item.key}
              role="menuitem"
              onClick={() => { setOpen(false); item.onClick(); }}
              className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium focus-visible:outline-none ${item.danger
                ? "text-rose-600 hover:bg-rose-50 focus-visible:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10"
                : "text-slate-700 hover:bg-slate-50 focus-visible:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"}`}
            >
              <item.icon className="h-4 w-4" /> {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ConfirmDialog({ title, message, confirmLabel, onCancel, onConfirm }: {
  title: string; message: string; confirmLabel: string; onCancel: () => void; onConfirm: () => void;
}) {
  useEscape(true, onCancel);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={onCancel}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className={`${CARD} w-full max-w-md p-6`} onClick={e => e.stopPropagation()}>
        <div className="flex gap-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
            <Trash2 className="h-5 w-5" />
          </span>
          <div>
            <h3 id="confirm-title" className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
            <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{message}</p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button autoFocus onClick={onCancel} className={`${BTN} ${BTN_VARIANTS.secondary}`}>Cancel</button>
          <button onClick={onConfirm} className={`${BTN} bg-rose-600 text-white hover:bg-rose-700`}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

// ── Profile tab ──────────────────────────────────────────────────────────────

function SectionCard({ icon: Icon, title, children }: { icon: typeof User; title: string; children: React.ReactNode }) {
  return (
    <section className={`${CARD} p-5 sm:p-6`}>
      <h3 className="mb-5 flex items-center gap-2.5 text-[15px] font-semibold text-slate-900 dark:text-white">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-800 dark:text-brand-300">
          <Icon className="h-4 w-4" />
        </span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Fact({ label, value, full, href }: { label: string; value?: React.ReactNode; full?: boolean; href?: string }) {
  const empty = value === undefined || value === null || value === "";
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-sm text-slate-900 dark:text-slate-100">
        {empty ? <span className="text-slate-400 dark:text-slate-500">—</span>
          : href ? <a href={href} className="text-brand-700 hover:underline dark:text-brand-300">{value}</a>
          : value}
      </dd>
    </div>
  );
}

type PreviewItem = { src: string; title: string; filename: string };

function Lightbox({ preview, onClose }: { preview: PreviewItem; onClose: () => void }) {
  useEscape(true, onClose);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={preview.title} className={`${CARD} flex max-h-[92vh] w-full max-w-5xl flex-col`} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
          <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">{preview.title}</h3>
          <div className="flex shrink-0 items-center gap-2">
            <a href={preview.src} download={preview.filename} className={`${BTN} ${BTN_VARIANTS.primary}`}>
              <Download className="h-4 w-4" /> Download
            </a>
            <button onClick={onClose} aria-label="Close preview" className={`rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 ${FOCUS}`}>
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-3">
          {preview.src.startsWith("data:application/pdf") ? (
            <iframe src={preview.src} title={preview.title} className="h-[78vh] w-full rounded-lg" />
          ) : (
            <img src={preview.src} alt={preview.title} className="mx-auto max-h-[78vh] w-auto rounded-lg object-contain" />
          )}
        </div>
      </div>
    </div>
  );
}

function ProfileTab({ app }: { app: JobApplication }) {
  const [preview, setPreview] = useState<PreviewItem | null>(null);
  const closePreview = useCallback(() => setPreview(null), []);

  const dlName = app.fullName.replace(/\s+/g, "_");
  const experience = app.yearsOfExperience === "Fresh" ? "Fresh graduate" : `${app.yearsOfExperience} yr${Number(app.yearsOfExperience) === 1 ? "" : "s"}`;
  const hobbies = app.hobbies ? app.hobbies.split(",").map(h => h.trim()).filter(Boolean) : [];
  const isPdf = !!app.cvData?.startsWith("data:application/pdf");

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <SectionCard icon={User} title="Personal Information">
        <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
          <Fact label="Date of birth" value={fmtBirthDate(app.birthDate)} />
          <Fact label="Gender" value={app.gender} />
          <Fact label="Marital status" value={app.maritalStatus} />
          {app.gender === "Male" && <Fact label="Military service" value={app.militaryStatus} />}
          <Fact label="Address" value={app.address} full />
        </dl>
      </SectionCard>

      <SectionCard icon={GraduationCap} title="Professional Details">
        <div className="mb-5 grid grid-cols-3 gap-2">
          {([
            ["Experience", experience],
            ["Degree", app.qualification],
            ["GPA", app.gpa],
          ] as [string, string | undefined][]).map(([label, value]) => (
            <div key={label} className="rounded-lg bg-slate-50 px-2 py-3 text-center dark:bg-slate-900">
              <p className="truncate text-[15px] font-semibold text-slate-900 dark:text-white" title={value}>{value || "—"}</p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{label}</p>
            </div>
          ))}
        </div>
        <dl className="grid grid-cols-1 gap-y-5">
          <Fact label="University" value={app.university} />
          <Fact label="Certificates & courses" value={app.certificates} />
          {app.howDidYouHear && <Fact label="How they heard about us" value={app.howDidYouHear} />}
          <Fact
            label="Hobbies"
            value={hobbies.length > 0 ? (
              <span className="flex flex-wrap gap-1.5">
                {hobbies.map(h => (
                  <span key={h} className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-800 dark:text-brand-300">{h}</span>
                ))}
              </span>
            ) : undefined}
          />
        </dl>
      </SectionCard>

      <div className="xl:col-span-2">
        <SectionCard icon={Briefcase} title="Work Experience">
          {app.workExperience && app.workExperience.length > 0 ? (
            <ol className="relative ml-1.5 space-y-6 border-l border-slate-200 pl-6 dark:border-slate-700">
              {app.workExperience.map((w, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2 border-brand-700 bg-white ring-4 ring-white dark:border-brand-300 dark:bg-brand-950 dark:ring-brand-950" aria-hidden="true" />
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{w.jobTitle || "—"}</h4>
                    <span className="text-sm text-slate-400">at</span>
                    <span className="text-sm font-medium text-brand-700 dark:text-brand-300">{w.companyName || "—"}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {fmtMonth(w.from) || "?"} – {fmtMonth(w.to) || "Present"}
                    </span>
                  </div>
                  {w.responsibilities
                    ? <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">{w.responsibilities}</p>
                    : <p className="mt-1.5 text-sm text-slate-400">—</p>}
                </li>
              ))}
            </ol>
          ) : (
            <div className="flex flex-col items-center rounded-lg border border-dashed border-slate-200 py-8 text-center dark:border-slate-700">
              <Briefcase className="h-6 w-6 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">No work experience listed</p>
              <p className="mt-0.5 text-xs text-slate-500">{app.yearsOfExperience === "Fresh" ? "The candidate applied as a fresh graduate." : "The candidate didn't add any previous positions."}</p>
            </div>
          )}
        </SectionCard>
      </div>

      <div className="xl:col-span-2">
        <SectionCard icon={FileText} title="Documents">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <div className="lg:col-span-3">
              <p className="mb-3 text-xs font-medium text-slate-500 dark:text-slate-400">National ID</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <SensitiveImageCard
                  src={app.idFrontData}
                  label="Front side"
                  filename={`${dlName}_ID_front`}
                  onView={() => setPreview({ src: app.idFrontData!, title: "National ID — Front", filename: `${dlName}_ID_front` })}
                />
                <SensitiveImageCard
                  src={app.idBackData}
                  label="Back side"
                  filename={`${dlName}_ID_back`}
                  onView={() => setPreview({ src: app.idBackData!, title: "National ID — Back", filename: `${dlName}_ID_back` })}
                />
              </div>
            </div>

            <div className="lg:col-span-2">
              <p className="mb-3 text-xs font-medium text-slate-500 dark:text-slate-400">Resume / CV</p>
              {app.cvData ? (
                <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                      <FileText className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white" title={app.cvFileName}>{app.cvFileName || "CV"}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {dataUrlSize(app.cvData)} · Uploaded {friendlyDate(app.submittedAt.slice(0, 10))}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    {isPdf ? (
                      <button onClick={() => setPreview({ src: app.cvData!, title: app.cvFileName || "CV", filename: app.cvFileName || `${dlName}_CV` })} className={`${BTN} ${BTN_VARIANTS.secondary}`}>
                        <Eye className="h-4 w-4" /> Preview
                      </button>
                    ) : <span />}
                    <a href={app.cvData} download={app.cvFileName || `${dlName}_CV`} className={`${BTN} ${BTN_VARIANTS.primary}`}>
                      <Download className="h-4 w-4" /> Download
                    </a>
                  </div>
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-400 dark:border-slate-700">— No CV uploaded</p>
              )}
            </div>
          </div>
        </SectionCard>
      </div>

      {preview && <Lightbox preview={preview} onClose={closePreview} />}
    </div>
  );
}

function SensitiveImageCard({ src, label, filename, onView }: { src?: string; label: string; filename: string; onView: () => void }) {
  const [revealed, setRevealed] = useState(false);

  if (!src) {
    return (
      <div className="grid aspect-[16/10] place-items-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400 dark:border-slate-700">
        <span>{label}: —</span>
      </div>
    );
  }

  return (
    <figure className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
      <div className="group relative aspect-[16/10] overflow-hidden bg-slate-100 dark:bg-slate-900">
        <img
          src={src}
          alt={revealed ? `National ID ${label.toLowerCase()}` : ""}
          className={`h-full w-full object-cover transition duration-300 ${revealed ? "" : "scale-110 blur-xl"}`}
        />
        {!revealed ? (
          <button
            onClick={() => setRevealed(true)}
            aria-label={`Reveal National ID ${label.toLowerCase()}`}
            className={`absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-slate-900/40 text-white ${FOCUS}`}
          >
            <Lock className="h-5 w-5" />
            <span className="text-sm font-semibold">Click to reveal</span>
            <span className="text-xs text-white/80">Sensitive document</span>
          </button>
        ) : (
          <div
            onClick={onView}
            className="absolute inset-0 flex cursor-zoom-in items-center justify-center gap-2 bg-slate-900/0 opacity-0 transition group-hover:bg-slate-900/45 group-hover:opacity-100 focus-within:bg-slate-900/45 focus-within:opacity-100"
          >
            <button onClick={e => { e.stopPropagation(); onView(); }} className={`${BTN} bg-white text-slate-800 hover:bg-slate-100`}>
              <Eye className="h-4 w-4" /> View
            </button>
            <a href={src} download={filename} onClick={e => e.stopPropagation()} className={`${BTN} bg-white text-slate-800 hover:bg-slate-100`}>
              <Download className="h-4 w-4" /> Download
            </a>
          </div>
        )}
      </div>
      <figcaption className="flex items-center justify-between border-t border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-brand-950">
        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
        {revealed && (
          <button onClick={() => setRevealed(false)} aria-label={`Hide National ID ${label.toLowerCase()}`} className={`flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 ${FOCUS}`}>
            <EyeOff className="h-3.5 w-3.5" /> Hide
          </button>
        )}
      </figcaption>
    </figure>
  );
}

// ── Interviews tab ───────────────────────────────────────────────────────────

function InterviewsTab({ app }: { app: JobApplication; employeeName: string }) {
  const identity = useIdentity();
  const [feedbackFor, setFeedbackFor] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [result, setResult] = useState<"Passed" | "Failed">("Passed");
  const [rating, setRating] = useState(0);
  const [recommendation, setRecommendation] = useState<"Hire" | "Hold" | "No Hire">("Hire");
  const [showNextIv, setShowNextIv] = useState<string | null>(null);
  const [nextDate, setNextDate] = useState(todayISO());
  const [nextTime, setNextTime] = useState("10:00");
  const [nextInterviewerId, setNextInterviewerId] = useState("");
  const [scheduledWA, setScheduledWA] = useState<{ round: number; date: string; time: string; interviewerName: string } | null>(null);
  const [rescheduleFor, setRescheduleFor] = useState<string | null>(null);
  const [rsDate, setRsDate] = useState(todayISO());
  const [rsTime, setRsTime] = useState("10:00");
  const [cancelFor, setCancelFor] = useState<string | null>(null);
  const [rescheduleWA, setRescheduleWA] = useState<{ round: number; date: string; time: string } | null>(null);
  const [cancelWA, setCancelWA] = useState<{ round: number } | null>(null);
  const employees = useMemo(() => loadEmployees(), []);
  const interviewers = useMemo(() => employees.filter(e =>
    ["CEO / Owner", "Sales Manager", "Operations Admin"].includes(e.role)
  ), [employees]);

  function handleReschedule(iv: { id: string; round: number }) {
    if (!rsDate || !rsTime) return;
    rescheduleInterview(app.id, iv.id, rsDate, rsTime, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "interview_rescheduled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview Round ${iv.round} rescheduled to ${rsDate} ${rsTime}`, details: app.jobTitle });
    setRescheduleWA({ round: iv.round, date: rsDate, time: rsTime });
    setRescheduleFor(null);
  }

  function handleCancel(iv: { id: string; round: number }) {
    cancelInterview(app.id, iv.id, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "interview_cancelled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview Round ${iv.round} cancelled`, details: app.jobTitle });
    setCancelWA({ round: iv.round });
    setCancelFor(null);
  }

  function sendRescheduleWA() {
    if (!rescheduleWA) return;
    const firstName = app.fullName.split(" ")[0];
    const dateStr = new Date(rescheduleWA.date + "T12:00:00").toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" });
    const officeName = loadOffice().name;
    const msg = `Hi ${firstName},\n\nYour Round ${rescheduleWA.round} interview for ${app.jobTitle} has been rescheduled:\n\n📅 ${dateStr}\n⏰ ${timeLabel(rescheduleWA.time)}\n📍 ${officeName}\n\nSorry for any inconvenience. Please confirm you can make the new time.`;
    const waNum = (app.phone || "").replace(/\D/g, "");
    const intl = waNum.startsWith("0") ? `20${waNum.slice(1)}` : waNum;
    window.open(`https://api.whatsapp.com/send?${intl ? `phone=${intl}&` : ""}text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
    logCandidateComm(app.id, { type: "interview_invite", label: `Round ${rescheduleWA.round} reschedule notice — ${dateStr} at ${timeLabel(rescheduleWA.time)}`, sentAt: new Date().toISOString(), sentByName: identity.employeeName });
    setRescheduleWA(null);
  }

  function sendCancelWA() {
    if (!cancelWA) return;
    const firstName = app.fullName.split(" ")[0];
    const msg = `Hi ${firstName},\n\nWe regret to inform you that your Round ${cancelWA.round} interview for the ${app.jobTitle} position has been cancelled.\n\nWe will be in touch regarding next steps. Thank you for your understanding.`;
    const waNum = (app.phone || "").replace(/\D/g, "");
    const intl = waNum.startsWith("0") ? `20${waNum.slice(1)}` : waNum;
    window.open(`https://api.whatsapp.com/send?${intl ? `phone=${intl}&` : ""}text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
    logCandidateComm(app.id, { type: "other", label: `Round ${cancelWA.round} interview cancellation notice sent`, sentAt: new Date().toISOString(), sentByName: identity.employeeName });
    setCancelWA(null);
  }

  function handleComplete(interviewId: string) {
    completeInterview(app.id, interviewId, feedback, result, rating || undefined, recommendation, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "interview_completed", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview completed: ${result} · ${recommendation}${rating ? ` · ${rating}/5` : ""}`, details: `${app.fullName} · ${app.jobTitle}${feedback ? ` — "${feedback}"` : ""}` });
    setFeedbackFor(null);
    setFeedback("");
    setRating(0);
    setRecommendation("Hire");
  }

  function handleScheduleNext(afterRound: number) {
    const interviewer = interviewers.find(e => e.id === nextInterviewerId);
    if (!interviewer || !nextDate || !nextTime) return;
    addInterview(app.id, {
      date: nextDate, time: nextTime,
      interviewerId: interviewer.id,
      interviewerName: interviewer.name,
      round: afterRound + 1,
      feedback: "",
      result: "Pending",
    }, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "interview_scheduled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview Round ${afterRound + 1} scheduled`, details: `${app.fullName} · ${app.jobTitle} — ${nextDate} ${nextTime} with ${interviewer.name}` });
    setScheduledWA({ round: afterRound + 1, date: nextDate, time: nextTime, interviewerName: interviewer.name });
    setShowNextIv(null);
    setNextInterviewerId("");
  }

  function sendInterviewWA() {
    if (!scheduledWA) return;
    const firstName = app.fullName.split(" ")[0];
    const dateStr = new Date(scheduledWA.date + "T12:00:00").toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" });
    const officeName = loadOffice().name;
    const msg = `Hi ${firstName},\n\nWe're confirming your Round ${scheduledWA.round} interview for the ${app.jobTitle} position:\n\n📅 ${dateStr}\n⏰ ${timeLabel(scheduledWA.time)}\n👤 With: ${scheduledWA.interviewerName}\n📍 ${officeName}\n\nPlease confirm your attendance. Looking forward to meeting you!`;
    const waNum = (app.phone || "").replace(/\D/g, "");
    const intl = waNum.startsWith("0") ? `20${waNum.slice(1)}` : waNum;
    const url = `https://api.whatsapp.com/send?${intl ? `phone=${intl}&` : ""}text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    logCandidateComm(app.id, { type: "interview_invite", label: `Round ${scheduledWA.round} interview invite — ${dateStr} at ${timeLabel(scheduledWA.time)}`, sentAt: new Date().toISOString(), sentByName: identity.employeeName });
  }

  if (app.interviews.length === 0) {
    return (
      <div className="rounded-xl bg-white py-16 text-center shadow-sm">
        <Calendar className="mx-auto mb-3 h-10 w-10 text-slate-300" />
        <p className="text-sm font-semibold text-slate-500">No interviews scheduled yet</p>
      </div>
    );
  }

  const lastIv = app.interviews[app.interviews.length - 1];
  const canAddNext = lastIv.result === "Passed";

  return (
    <div className="space-y-3">
      {/* WA invite banner after scheduling a new round */}
      {scheduledWA && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-800/50 dark:bg-emerald-950/30">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">Round {scheduledWA.round} scheduled</p>
              <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-400">
                {new Date(scheduledWA.date + "T12:00:00").toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })} at {timeLabel(scheduledWA.time)} · {scheduledWA.interviewerName}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button onClick={sendInterviewWA}
                className="flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1ebe5d] transition">
                <WAIcon className="h-3.5 w-3.5" /> Send WA invite
              </button>
              <button onClick={() => setScheduledWA(null)} className="rounded-lg p-1 text-emerald-500 hover:bg-emerald-100 dark:hover:bg-emerald-900/40">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
      {/* WA banner after reschedule */}
      {rescheduleWA && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-800/50 dark:bg-blue-950/30">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <p className="text-sm font-semibold text-blue-800 dark:text-blue-300">Round {rescheduleWA.round} rescheduled</p>
              <p className="mt-0.5 text-xs text-blue-700 dark:text-blue-400">
                New date: {new Date(rescheduleWA.date + "T12:00:00").toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })} at {timeLabel(rescheduleWA.time)}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button onClick={sendRescheduleWA}
                className="flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1ebe5d] transition">
                <WAIcon className="h-3.5 w-3.5" /> Notify candidate
              </button>
              <button onClick={() => setRescheduleWA(null)} className="rounded-lg p-1 text-blue-500 hover:bg-blue-100">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
      {/* WA banner after cancel */}
      {cancelWA && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-800/50 dark:bg-rose-950/30">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <p className="text-sm font-semibold text-rose-800 dark:text-rose-300">Round {cancelWA.round} interview cancelled</p>
              <p className="mt-0.5 text-xs text-rose-700 dark:text-rose-400">Notify the candidate via WhatsApp</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button onClick={sendCancelWA}
                className="flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1ebe5d] transition">
                <WAIcon className="h-3.5 w-3.5" /> Notify candidate
              </button>
              <button onClick={() => setCancelWA(null)} className="rounded-lg p-1 text-rose-500 hover:bg-rose-100">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
      {app.interviews.map((iv) => (
        <div key={iv.id} className="rounded-xl bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-slate-900">Interview Round {iv.round}</h4>
                {iv.cancelled && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">CANCELLED</span>}
                {!iv.cancelled && iv.result === "Passed" && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">PASSED</span>}
                {!iv.cancelled && iv.result === "Failed" && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">FAILED</span>}
                {!iv.cancelled && iv.result === "Not Attended" && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-700">NOT ATTENDED</span>}
                {!iv.cancelled && (!iv.result || iv.result === "Pending") && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">PENDING</span>}
                {iv.rescheduledFrom && <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-600">RESCHEDULED</span>}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                <Calendar className="mr-1 inline h-3 w-3" />{friendlyDate(iv.date)} at {timeLabel(iv.time)}
                <span className="mx-2">·</span>
                <User className="mr-1 inline h-3 w-3" />{iv.interviewerName}
              </p>
              {iv.rescheduledFrom && (
                <p className="mt-0.5 text-xs text-blue-500">Was: {iv.rescheduledFrom.date} {iv.rescheduledFrom.time}</p>
              )}
              {iv.completedAt && (iv.rating || iv.recommendation) && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {iv.rating ? (
                    <span className="flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                      {"★".repeat(iv.rating)}{"☆".repeat(5 - iv.rating)} {iv.rating}/5
                    </span>
                  ) : null}
                  {iv.recommendation && (
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      iv.recommendation === "Hire" ? "bg-emerald-100 text-emerald-700" :
                      iv.recommendation === "Hold" ? "bg-amber-100 text-amber-700" :
                      "bg-rose-100 text-rose-700"
                    }`}>{iv.recommendation}</span>
                  )}
                </div>
              )}
              {iv.feedback && (
                <div className="mt-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                  <p className="font-semibold text-slate-500 mb-1">Feedback:</p>
                  {iv.feedback}
                </div>
              )}
            </div>

            {!iv.cancelled && (!iv.result || iv.result === "Pending") && feedbackFor !== iv.id && rescheduleFor !== iv.id && cancelFor !== iv.id && (
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                <button onClick={() => setFeedbackFor(iv.id)} className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800">
                  Complete
                </button>
                <button onClick={() => { setRescheduleFor(iv.id); setRsDate(todayISO()); setRsTime(iv.time); }} className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition">
                  Reschedule
                </button>
                <button
                  onClick={() => { recordNotAttended(app.id, iv.id, identity.employeeName); logAuditEvent({ category: "recruitment", action: "interview_not_attended", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview Round ${iv.round} — candidate did not attend`, details: app.jobTitle }); }}
                  className="rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100 transition"
                >
                  Not Attended
                </button>
                <button onClick={() => setCancelFor(iv.id)} className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition">
                  Cancel
                </button>
              </div>
            )}
          </div>

          {/* Feedback form */}
          {feedbackFor === iv.id && (
            <div className="mt-3 border-t border-slate-100 pt-3 space-y-3">
              {/* Star rating */}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-600">Rating</p>
                <div className="flex gap-1">
                  {[1,2,3,4,5].map(s => (
                    <button key={s} type="button" onClick={() => setRating(s === rating ? 0 : s)}
                      className={`text-xl leading-none transition ${s <= rating ? "text-amber-400" : "text-slate-200 hover:text-amber-300"}`}>
                      ★
                    </button>
                  ))}
                  {rating > 0 && <span className="ml-1 self-center text-xs text-slate-500">{rating}/5</span>}
                </div>
              </div>
              {/* Recommendation */}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-600">Recommendation</p>
                <div className="flex gap-2">
                  {(["Hire", "Hold", "No Hire"] as const).map(rec => (
                    <button key={rec} type="button" onClick={() => setRecommendation(rec)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${recommendation === rec
                        ? rec === "Hire" ? "bg-emerald-500 text-white" : rec === "Hold" ? "bg-amber-500 text-white" : "bg-rose-500 text-white"
                        : "border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
                      {rec}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                className="w-full min-h-[80px] resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700"
                value={feedback}
                onChange={e => setFeedback(e.target.value)}
                placeholder="Interview notes..."
              />
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name={`result-${iv.id}`} checked={result === "Passed"} onChange={() => setResult("Passed")} className="text-emerald-600" />
                  <span className="text-sm font-medium text-emerald-700">Passed</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name={`result-${iv.id}`} checked={result === "Failed"} onChange={() => setResult("Failed")} className="text-rose-600" />
                  <span className="text-sm font-medium text-rose-700">Failed</span>
                </label>
                <div className="flex-1" />
                <button onClick={() => { setFeedbackFor(null); setRating(0); setRecommendation("Hire"); }} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100">Cancel</button>
                <button onClick={() => handleComplete(iv.id)} disabled={!feedback.trim()} className="rounded-lg bg-brand-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-50">
                  Submit
                </button>
              </div>
            </div>
          )}
          {/* Reschedule inline form */}
          {rescheduleFor === iv.id && (
            <div className="mt-3 border-t border-slate-100 pt-3 space-y-3">
              <p className="text-xs font-bold text-blue-700 uppercase tracking-wide">Reschedule Round {iv.round}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">New Date *</label>
                  <input type="date" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700" value={rsDate} onChange={e => setRsDate(e.target.value)} min={todayISO()} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">New Time *</label>
                  <input type="time" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700" value={rsTime} onChange={e => setRsTime(e.target.value)} />
                </div>
              </div>
              <div className="flex items-center gap-2 justify-end">
                <button onClick={() => setRescheduleFor(null)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100">Cancel</button>
                <button onClick={() => handleReschedule(iv)} disabled={!rsDate || !rsTime} className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  Reschedule
                </button>
              </div>
            </div>
          )}
          {/* Cancel confirmation */}
          {cancelFor === iv.id && (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="text-sm font-semibold text-rose-700 mb-3">Cancel Round {iv.round} interview?</p>
              <p className="text-xs text-slate-500 mb-3">The application will return to &quot;Under Review&quot; status. You can then reschedule or proceed differently.</p>
              <div className="flex items-center gap-2 justify-end">
                <button onClick={() => setCancelFor(null)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100">Keep interview</button>
                <button onClick={() => handleCancel(iv)} className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700">
                  Confirm cancel
                </button>
              </div>
            </div>
          )}
        </div>
      ))}

      {/* Schedule next interview after a Passed result */}
      {canAddNext && showNextIv !== lastIv.id && (
        <button
          onClick={() => { setShowNextIv(lastIv.id); setNextDate(todayISO()); setNextTime("10:00"); setNextInterviewerId(""); }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-brand-200 bg-brand-50 py-3 text-xs font-semibold text-brand-700 hover:border-brand-400 hover:bg-brand-100 transition"
        >
          <Calendar className="h-4 w-4" /> Schedule Next Interview (Round {lastIv.round + 1})
        </button>
      )}

      {canAddNext && showNextIv === lastIv.id && (
        <div className="rounded-xl bg-brand-50 p-4 space-y-3">
          <p className="text-xs font-bold text-brand-800 uppercase tracking-wide">Schedule Interview — Round {lastIv.round + 1}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Date *</label>
              <input type="date" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700" value={nextDate} onChange={e => setNextDate(e.target.value)} min={todayISO()} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Time *</label>
              <input type="time" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700" value={nextTime} onChange={e => setNextTime(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Interviewer *</label>
            <select className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700" value={nextInterviewerId} onChange={e => setNextInterviewerId(e.target.value)}>
              <option value="">Select interviewer...</option>
              {interviewers.map(e => <option key={e.id} value={e.id}>{e.name} ({e.role})</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2 justify-end">
            <button onClick={() => setShowNextIv(null)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-white">Cancel</button>
            <button onClick={() => handleScheduleNext(lastIv.round)} disabled={!nextInterviewerId || !nextDate || !nextTime} className="rounded-lg bg-brand-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
              Schedule
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Exams tab ────────────────────────────────────────────────────────────────

function ExamsTab({ app }: { app: JobApplication }) {
  const [scoreFor, setScoreFor] = useState<string | null>(null);
  const [score, setScore] = useState("");
  const [examNotes, setExamNotes] = useState("");
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [editSettingsFor, setEditSettingsFor] = useState<string | null>(null);

  function handleComplete(examId: string) {
    completeExam(app.id, examId, score, examNotes);
    setScoreFor(null);
    setScore("");
    setExamNotes("");
  }

  function copyExamLink(token: string) {
    const url = `${window.location.origin}/exam/${token}`;
    navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  }

  if (app.exams.length === 0) {
    return (
      <div className="rounded-xl bg-white py-16 text-center shadow-sm">
        <BookOpen className="mx-auto mb-3 h-10 w-10 text-slate-300" />
        <p className="text-sm font-semibold text-slate-500">No exams scheduled yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {app.exams.map(ex => (
        <div key={ex.id} className="rounded-xl bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-bold text-slate-900">{ex.title}</h4>
                {ex.completedAt ? (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">SCORED</span>
                ) : ex.lockedAt ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700"><Lock className="h-2.5 w-2.5" /> LOCKED</span>
                ) : ex.candidateSubmittedAt ? (
                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">SUBMITTED</span>
                ) : ex.candidateStartedAt ? (
                  <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-bold text-brand-700">IN PROGRESS</span>
                ) : (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">PENDING</span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                <Clock className="mr-1 inline h-3 w-3" />{friendlyDate(ex.scheduledAt.slice(0, 10))} at {timeLabel(ex.scheduledAt.slice(11, 16))}
              </p>
              {ex.instructions && (
                <p className="mt-1 text-xs text-slate-600">{ex.instructions}</p>
              )}

              {/* Exam Link */}
              {ex.token && (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-[11px] text-slate-400">Exam Link:</span>
                  <button onClick={() => copyExamLink(ex.token)} className="flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-brand-700 hover:bg-slate-200 transition">
                    {copiedToken === ex.token ? <><Check className="h-3 w-3" /> Copied!</> : <><Copy className="h-3 w-3" /> Copy Link</>}
                  </button>
                  {app.phone && !ex.candidateSubmittedAt && (
                    <button
                      onClick={() => window.open(examInviteUrl(app, ex), "_blank", "noopener,noreferrer")}
                      className="flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 transition"
                    >
                      <WAIcon className="h-3 w-3" /> Send on WhatsApp
                    </button>
                  )}
                </div>
              )}
              {ex.token && !ex.candidateSubmittedAt && <PrototypeLinkNote className="mt-1" />}

              {/* Candidate timeline */}
              {(ex.candidateVerifiedAt || ex.candidateStartedAt || ex.candidateSubmittedAt) && (
                <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-400">
                  {ex.candidateVerifiedAt && <span>Verified: {new Date(ex.candidateVerifiedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>}
                  {ex.candidateStartedAt && <span>Started: {new Date(ex.candidateStartedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>}
                  {ex.candidateSubmittedAt && <span className="text-emerald-600 font-medium">Submitted: {new Date(ex.candidateSubmittedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>}
                </div>
              )}

              {/* Proctoring */}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3 text-brand-700" />
                  {examLockEnabled(ex)
                    ? `Anti-cheating lock on · ${examAllowedExits(ex) === 0 ? "locks on first exit" : `${examAllowedExits(ex)} warning${examAllowedExits(ex) === 1 ? "" : "s"} before lock`}`
                    : "Anti-cheating lock off · exits are logged only"}
                </span>
                {!ex.completedAt && (
                  <button
                    onClick={() => setEditSettingsFor(editSettingsFor === ex.id ? null : ex.id)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-brand-700 hover:text-brand-700"
                  >
                    {editSettingsFor === ex.id ? "Close" : "Edit settings"}
                  </button>
                )}
              </div>
              {editSettingsFor === ex.id && (
                <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Anti-cheating settings</p>
                  <label className="mt-2 flex items-center gap-2 text-[12px] text-slate-700">
                    <input
                      type="checkbox"
                      checked={examLockEnabled(ex)}
                      onChange={e => updateExamSettings(app.id, ex.id, { lockEnabled: e.target.checked })}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-brand-700 focus:ring-brand-700"
                    />
                    <span>Lock the exam when the candidate leaves beyond the allowed warnings</span>
                  </label>
                  <div className="mt-2 flex items-center gap-2 text-[12px] text-slate-700">
                    <label htmlFor={`allowed-${ex.id}`} className="shrink-0">Warnings before locking</label>
                    <select
                      id={`allowed-${ex.id}`}
                      value={examAllowedExits(ex)}
                      onChange={e => updateExamSettings(app.id, ex.id, { allowedExits: Number(e.target.value) })}
                      disabled={!examLockEnabled(ex)}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[12px] focus:border-brand-700 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                    >
                      <option value={0}>0 — lock on first exit</option>
                      <option value={1}>1 warning</option>
                      <option value={2}>2 warnings</option>
                      <option value={3}>3 warnings</option>
                    </select>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">Changes take effect the next time the candidate opens the exam link.</p>
                </div>
              )}
              {(ex.violations?.length ?? 0) > 0 && (
                <div className={`mt-2 rounded-lg border p-3 ${ex.lockedAt ? "border-rose-200 bg-rose-50" : "border-amber-200 bg-amber-50"}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className={`flex items-center gap-1.5 text-xs font-semibold ${ex.lockedAt ? "text-rose-700" : "text-amber-800"}`}>
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {ex.lockedAt
                        ? `Locked ${new Date(ex.lockedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}, answers auto-submitted`
                        : `Candidate left the exam ${ex.violations!.length} time${ex.violations!.length === 1 ? "" : "s"}`}
                    </p>
                    {ex.lockedAt && !ex.completedAt && (
                      <button onClick={() => unlockExam(app.id, ex.id)}
                        className="flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                        title="Let the candidate reopen the link and continue. Their saved answers are kept.">
                        <LockOpen className="h-3 w-3" /> Unlock exam
                      </button>
                    )}
                  </div>
                  <ol className="mt-2 space-y-1">
                    {ex.violations!.map((v, vi) => (
                      <li key={vi} className="flex gap-2 text-[11px] text-slate-600">
                        <span className="w-28 shrink-0 tabular-nums text-slate-400">{new Date(v.at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
                        <span>{EXAM_VIOLATION_LABELS[v.type]}</span>
                      </li>
                    ))}
                  </ol>
                  {ex.unlockedAt && <p className="mt-2 text-[11px] text-slate-500">Unlocked by the hiring team on {new Date(ex.unlockedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}.</p>}
                </div>
              )}

              {/* Candidate answers */}
              {ex.candidateSubmittedAt && ex.questions && ex.questions.length > 0 && (
                <div className="mt-3 rounded-lg bg-slate-50 p-3 space-y-3">
                  <p className="text-xs font-semibold text-slate-600">Candidate Answers</p>
                  {ex.questions.map((q, qi) => (
                    <div key={qi} className="rounded-lg bg-white p-3 border border-slate-100">
                      <div className="flex items-baseline gap-1.5 mb-1">
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-700 text-[9px] font-bold text-white">{qi + 1}</span>
                        <p className="text-xs font-semibold text-slate-700">{q.question}</p>
                      </div>
                      <p className="ml-5.5 text-xs text-slate-600 whitespace-pre-wrap">{q.answer || <span className="italic text-slate-400">No answer provided</span>}</p>
                    </div>
                  ))}
                </div>
              )}

              {ex.score && (
                <div className="mt-2 rounded-lg bg-emerald-50 p-3 text-xs text-slate-700">
                  <p className="font-semibold text-emerald-700 mb-1">Score: {ex.score}</p>
                  {ex.notes && <p>{ex.notes}</p>}
                </div>
              )}
            </div>
            {!ex.completedAt && scoreFor !== ex.id && ex.candidateSubmittedAt && (
              <button onClick={() => setScoreFor(ex.id)} className="shrink-0 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800">
                Record Score
              </button>
            )}
          </div>

          {scoreFor === ex.id && (
            <div className="mt-3 border-t border-slate-100 pt-3 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Score</label>
                  <input className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={score} onChange={e => setScore(e.target.value)} placeholder="e.g. 85/100" />
                </div>
              </div>
              <textarea
                className="w-full min-h-[80px] resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700"
                value={examNotes}
                onChange={e => setExamNotes(e.target.value)}
                placeholder="Exam notes..."
              />
              <div className="flex items-center gap-2 justify-end">
                <button onClick={() => setScoreFor(null)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100">Cancel</button>
                <button onClick={() => handleComplete(ex.id)} disabled={!score.trim()} className="rounded-lg bg-brand-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-50">
                  Save
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Comms tab ────────────────────────────────────────────────────────────────

const COMM_ICONS: Record<CommLogEntry["type"], string> = {
  interview_invite: "📅",
  exam_link: "📝",
  acceptance: "🎉",
  rejection: "📋",
  welcome: "🔑",
  milestone: "🏁",
  other: "💬",
};

const COMM_LABELS: Record<CommLogEntry["type"], string> = {
  interview_invite: "Interview",
  exam_link: "Exam",
  acceptance: "Accepted",
  rejection: "Rejected",
  welcome: "Welcome",
  milestone: "Milestone",
  other: "Other",
};

// Comm-log type chips: same hue as the matching pipeline stage (invite = interview, exam link = exam).
const COMM_PILL: Record<CommLogEntry["type"], string> = {
  interview_invite: CATEGORY_PILL.teal,
  exam_link:        CATEGORY_PILL.cyan,
  acceptance:       CATEGORY_PILL.green,
  rejection:        CATEGORY_PILL.rose,
  welcome:          CATEGORY_PILL.blue,
  other:            CATEGORY_PILL.amber,
  milestone:        CATEGORY_PILL.slate,
};

function CommsTab({ app }: { app: JobApplication }) {
  const { employeeName: hrName } = useIdentity();
  const log = [...(app.commLog ?? [])].reverse();

  function handleResendWelcome() {
    if (!app.linkedEmployeeId) return;
    const token = generateWelcomeToken(app.linkedEmployeeId);
    if (!token) return;
    const link = `${getAppBaseUrl()}/welcome/${token}`;
    const firstName = app.fullName.split(" ")[0];
    const msg = buildWelcomeMessage({ firstName, jobTitle: app.jobTitle, welcomeLink: link });
    const waNum = (app.phone || "").replace(/\D/g, "");
    const intl = waNum.startsWith("0") ? `20${waNum.slice(1)}` : waNum;
    const url = `https://api.whatsapp.com/send?${intl ? `phone=${intl}&` : ""}text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    logCandidateComm(app.id, { type: "welcome", label: "Welcome link resent — account setup", sentAt: new Date().toISOString(), sentByName: hrName });
  }

  return (
    <div className="space-y-3">
      {/* Contract signed — for Accepted candidates not yet onboarded, or just onboarded */}
      {(app.status === "Accepted" || app.linkedEmployeeId) && (
        <div className={`flex items-center justify-between rounded-xl border px-4 py-3 ${
          app.contractSigned
            ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900/40 dark:bg-emerald-950/20"
            : "border-amber-200 bg-amber-50 dark:border-amber-900/40 dark:bg-amber-950/20"
        }`}>
          <div>
            <p className={`text-sm font-semibold ${app.contractSigned ? "text-emerald-900 dark:text-emerald-100" : "text-amber-900 dark:text-amber-100"}`}>
              Employment contract
            </p>
            {app.contractSigned
              ? <p className="text-xs text-emerald-700/70 dark:text-emerald-300/60">
                  Signed on {new Date(app.contractSignedAt!).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" })} by {app.contractSignedBy}
                </p>
              : <p className="text-xs text-amber-700/70 dark:text-amber-300/60">Not yet marked as signed</p>
            }
          </div>
          {!app.contractSigned && (
            <button
              onClick={() => markContractSigned(app.id, hrName)}
              className="flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800 transition"
            >
              <Check className="h-3.5 w-3.5" /> Mark signed
            </button>
          )}
        </div>
      )}

      {/* Resend welcome action — only for onboarded candidates */}
      {app.linkedEmployeeId && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
          <div>
            <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">Welcome link</p>
            <p className="text-xs text-emerald-700/70 dark:text-emerald-300/60">Send or resend the account setup link to the employee</p>
            <PrototypeLinkNote className="mt-1" />
          </div>
          <button
            onClick={handleResendWelcome}
            className="flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2 text-xs font-bold text-white hover:bg-[#1ebe5d] transition"
          >
            <WAIcon className="h-3.5 w-3.5" /> Send welcome link
          </button>
        </div>
      )}

      {log.length === 0 ? (
        <div className="rounded-xl bg-white py-14 text-center shadow-sm dark:bg-slate-900">
          <Send className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-500">No activity yet</p>
          <p className="mt-1 text-xs text-slate-400">Milestones and WhatsApp messages will appear here.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {log.map(entry => {
            const isMilestone = entry.type === "milestone";
            return (
              <div key={entry.id} className={`flex items-start gap-3 rounded-xl p-4 shadow-sm ${isMilestone ? "border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50" : "bg-white dark:bg-slate-900"}`}>
                <span className="mt-0.5 text-lg leading-none">{COMM_ICONS[entry.type]}</span>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${isMilestone ? "text-slate-600 dark:text-slate-300" : "text-slate-800 dark:text-slate-100"}`}>{entry.label}</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {isMilestone ? "Recorded by" : "Sent by"} {entry.sentByName} · {new Date(entry.sentAt).toLocaleString("en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${COMM_PILL[entry.type]}`}>
                  {COMM_LABELS[entry.type]}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Schedule Interview modal ─────────────────────────────────────────────────

function ScheduleInterviewModal({ app, employees, onClose }: {
  app: JobApplication;
  employees: { id: string; name: string; role: string }[];
  onClose: () => void;
}) {
  const identity = useIdentity();
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState("10:00");
  const [interviewerId, setInterviewerId] = useState("");
  const [addSecond, setAddSecond] = useState(false);
  const [date2, setDate2] = useState(todayISO());
  const [time2, setTime2] = useState("14:00");
  const [interviewerId2, setInterviewerId2] = useState("");
  const [scheduled, setScheduled] = useState<{ date: string; time: string; round: number } | null>(null);

  const interviewers = employees.filter(e =>
    ["CEO / Owner", "Sales Manager", "Operations Admin"].includes(e.role)
  );

  const nextRound = app.interviews.length + 1;

  function handleSchedule() {
    const interviewer = interviewers.find(e => e.id === interviewerId);
    if (!interviewer || !date || !time) return;
    addInterview(app.id, {
      date, time,
      interviewerId: interviewer.id,
      interviewerName: interviewer.name,
      round: nextRound,
      feedback: "",
      result: "Pending",
    }, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "interview_scheduled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview Round ${nextRound} scheduled`, details: `${app.fullName} · ${app.jobTitle} — ${date} ${time} with ${interviewer.name}` });

    if (addSecond) {
      const interviewer2 = interviewers.find(e => e.id === interviewerId2);
      if (interviewer2 && date2 && time2) {
        addInterview(app.id, {
          date: date2, time: time2,
          interviewerId: interviewer2.id,
          interviewerName: interviewer2.name,
          round: nextRound + 1,
          feedback: "",
          result: "Pending",
        }, identity.employeeName);
        logAuditEvent({ category: "recruitment", action: "interview_scheduled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview Round ${nextRound + 1} scheduled`, details: `${app.fullName} · ${app.jobTitle} — ${date2} ${time2} with ${interviewer2.name}` });
      }
    }
    setScheduled({ date, time, round: nextRound });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">Schedule Interview — Round {nextRound}</h3>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100"><X className="h-5 w-5 text-slate-400" /></button>
        </div>
        <p className="mb-4 text-sm text-slate-500">for <span className="font-medium text-slate-700">{app.fullName}</span></p>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Date *</label>
              <input type="date" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={date} onChange={e => setDate(e.target.value)} min={todayISO()} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Time *</label>
              <input type="time" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={time} onChange={e => setTime(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Interviewer *</label>
            <select className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={interviewerId} onChange={e => setInterviewerId(e.target.value)}>
              <option value="">Select interviewer...</option>
              {interviewers.map(e => <option key={e.id} value={e.id}>{e.name} ({e.role})</option>)}
            </select>
          </div>

          {/* Add second interview option */}
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={addSecond} onChange={e => setAddSecond(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-700" />
            <span className="text-sm text-slate-700">Also schedule a second interview (Round {nextRound + 1})</span>
          </label>

          {addSecond && (
            <div className="rounded-xl bg-slate-50 p-4 space-y-3">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Round {nextRound + 1}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Date</label>
                  <input type="date" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={date2} onChange={e => setDate2(e.target.value)} min={todayISO()} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Time</label>
                  <input type="time" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={time2} onChange={e => setTime2(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Interviewer</label>
                <select className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={interviewerId2} onChange={e => setInterviewerId2(e.target.value)}>
                  <option value="">Select interviewer...</option>
                  {interviewers.map(e => <option key={e.id} value={e.id}>{e.name} ({e.role})</option>)}
                </select>
              </div>
            </div>
          )}

          {!scheduled ? (
            <button onClick={handleSchedule} disabled={!interviewerId || !date || !time}
              className="w-full rounded-xl bg-brand-700 py-2.5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50">
              Schedule Interview{addSecond ? "s" : ""}
            </button>
          ) : (
            <div className="space-y-3 rounded-xl bg-emerald-50 p-4 dark:bg-emerald-950/20">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
                  Interview scheduled for {new Date(`${scheduled.date}T${scheduled.time}`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })} at {timeLabel(scheduled.time)}
                </p>
              </div>
              {app.phone && (
                <button
                  onClick={() => {
                    window.open(interviewInviteUrl(app, scheduled.date, scheduled.time, scheduled.round), "_blank", "noopener,noreferrer");
                    logCandidateComm(app.id, { type: "interview_invite", label: `Round ${scheduled.round} interview invite — ${new Date(`${scheduled.date}T12:00:00`).toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" })} at ${timeLabel(scheduled.time)}`, sentAt: new Date().toISOString(), sentByName: identity.employeeName });
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
                >
                  <WAIcon className="h-4 w-4" /> Send interview invite on WhatsApp
                </button>
              )}
              <button onClick={onClose} className="w-full rounded-xl border border-slate-200 bg-white py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-transparent dark:text-slate-200">
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Schedule Exam modal ──────────────────────────────────────────────────────

function ScheduleExamModal({ app, onClose }: { app: JobApplication; onClose: () => void }) {
  const identity = useIdentity();
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState("10:00");
  const [questions, setQuestions] = useState<string[]>([""]);
  const [lockEnabled, setLockEnabled] = useState(true);
  const [allowedExits, setAllowedExits] = useState(1);
  const canSchedule = !!title.trim() && !!date && !!time && questions.some(q => q.trim());

  function handleSchedule(sendOnWhatsApp: boolean) {
    if (!canSchedule) return;
    const exam = addExam(app.id, {
      title: title.trim(),
      instructions: instructions.trim(),
      questions: questions.filter(q => q.trim()).map(q => ({ question: q.trim() })),
      scheduledAt: `${date}T${time}:00`,
      notes: "",
      lockEnabled,
      allowedExits,
    }, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "exam_scheduled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Exam scheduled: ${title.trim()}`, details: `${app.fullName} · ${app.jobTitle} — ${date} ${time}` });
    if (sendOnWhatsApp && app.phone) {
      window.open(examInviteUrl(app, exam), "_blank", "noopener,noreferrer");
      logCandidateComm(app.id, { type: "exam_link", label: `Exam link sent — "${title.trim()}" on ${new Date(`${date}T12:00:00`).toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" })}`, sentAt: new Date().toISOString(), sentByName: identity.employeeName });
    }
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">Schedule Exam</h3>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100"><X className="h-5 w-5 text-slate-400" /></button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Exam Title *</label>
            <input className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Sales Assessment" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Date *</label>
              <input type="date" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={date} onChange={e => setDate(e.target.value)} min={todayISO()} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Time *</label>
              <input type="time" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={time} onChange={e => setTime(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Instructions</label>
            <textarea
              className="w-full min-h-[80px] resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700"
              value={instructions} onChange={e => setInstructions(e.target.value)}
              placeholder="Exam instructions for the candidate..."
            />
          </div>
          <div>
            <label className="mb-2 block text-xs font-semibold text-slate-600">Questions *</label>
            <div className="space-y-2">
              {questions.map((q, i) => (
                <div key={i} className="flex gap-2">
                  <span className="mt-2 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-600">{i + 1}</span>
                  <input className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={q} onChange={e => setQuestions(prev => { const n = [...prev]; n[i] = e.target.value; return n; })} placeholder={`Question ${i + 1}`} />
                  {questions.length > 1 && (
                    <button type="button" onClick={() => setQuestions(prev => prev.filter((_, j) => j !== i))} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setQuestions(prev => [...prev, ""])}
              className="mt-2 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-700/5 transition">
              <Plus className="h-3.5 w-3.5" /> Add Question
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" checked={lockEnabled} onChange={e => setLockEnabled(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-700" />
              <span>
                <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"><Lock className="h-3.5 w-3.5 text-brand-700" /> Anti-cheating lock</span>
                <span className="mt-0.5 block text-xs leading-5 text-slate-500">
                  Lock the exam and auto-submit the answers if the candidate leaves the exam page (switches app, minimizes, locks the phone, exits full screen or reloads). Every exit is logged either way.
                </span>
              </span>
            </label>
            {lockEnabled && (
              <div className="mt-3 pl-7">
                <label htmlFor="allowed-exits" className="mb-1 block text-xs font-semibold text-slate-600">Warnings before locking</label>
                <select id="allowed-exits" value={allowedExits} onChange={e => setAllowedExits(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700">
                  <option value={0}>None: lock on the first exit</option>
                  <option value={1}>1 warning, then lock (recommended)</option>
                  <option value={2}>2 warnings, then lock</option>
                  <option value={3}>3 warnings, then lock</option>
                </select>
              </div>
            )}
          </div>
          <div className="space-y-2 border-t border-slate-100 pt-4">
            {app.phone && (
              <button onClick={() => handleSchedule(true)} disabled={!canSchedule}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
                <WAIcon className="h-4 w-4" /> Schedule &amp; Send on WhatsApp
              </button>
            )}
            {app.phone && <PrototypeLinkNote />}
            <button onClick={() => handleSchedule(false)} disabled={!canSchedule}
              className={`w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50 ${app.phone
                ? "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                : "bg-brand-700 text-white hover:bg-brand-800"}`}>
              {app.phone ? "Schedule only (don't send)" : "Schedule Exam"}
            </button>
            {app.phone && (
              <p className="text-center text-xs text-slate-500">
                WhatsApp opens a chat with {app.phone} with the exam title, date, time and link ready to send.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Accept / Reject modal ────────────────────────────────────────────────────

function DecisionModal({ type, appId, applicantName, appPhone, appStartDate, onClose, onAccepted }: {
  type: "accept" | "reject";
  appId: string;
  applicantName: string;
  appPhone?: string;
  appStartDate?: string;
  onClose: () => void;
  onAccepted?: () => void;
}) {
  const identity = useIdentity();
  const [feedback, setFeedback] = useState("");
  const [agreedSalary, setAgreedSalary] = useState("");
  const [startDate, setStartDate] = useState(appStartDate ?? "");
  const [done, setDone] = useState(false);
  const isAccept = type === "accept";

  function handleSubmit() {
    if (isAccept) {
      const sal = agreedSalary ? Number(agreedSalary) : undefined;
      acceptApplication(appId, feedback, sal, startDate || undefined, identity.employeeName);
      logAuditEvent({ category: "recruitment", action: "application_accepted", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: applicantName, description: `Application accepted`, details: applicantName + (sal ? ` — salary ${sal.toLocaleString()} EGP` : "") + (startDate ? ` · start ${startDate}` : "") + (feedback ? ` — "${feedback}"` : "") });
    } else {
      rejectApplication(appId, feedback, identity.employeeName);
      logAuditEvent({ category: "recruitment", action: "application_rejected", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: applicantName, description: `Application rejected`, details: applicantName + (feedback ? ` — "${feedback}"` : "") });
    }
    setDone(true);
  }

  function waUrl(msg: string) {
    const digits = (appPhone || "").replace(/\D/g, "");
    const intl = digits.startsWith("0") ? `20${digits.slice(1)}` : digits;
    return `https://api.whatsapp.com/send?${intl ? `phone=${intl}&` : ""}text=${encodeURIComponent(msg)}`;
  }

  const firstName = applicantName.split(" ")[0];
  const COMPANY = "B Investment";

  const startDateFormatted = startDate
    ? new Date(startDate + "T12:00:00").toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric" })
    : null;

  const acceptMsg = [
    `🎉 Congratulations, *${firstName}*!`,
    "",
    `We are pleased to inform you that your application to join *${COMPANY}* has been accepted.`,
    feedback.trim() ? feedback.trim() : `We look forward to welcoming you to the team.`,
    "",
    startDateFormatted
      ? `📅 Your first day is *${startDateFormatted}*. Please arrive at the office by 9:00 AM.`
      : "Our HR team will be in touch shortly with your start date and onboarding details.",
    "",
    `*${COMPANY} HR Team*`,
  ].join("\n");

  const rejectMsg = [
    `Dear *${firstName}*,`,
    "",
    `Thank you for your interest in joining *${COMPANY}* and for taking the time to go through our application process.`,
    "",
    "After careful consideration, we regret to inform you that we will not be moving forward with your application at this time.",
    feedback.trim() ? `\n${feedback.trim()}\n` : "",
    "We appreciate your effort and wish you all the best in your future endeavours.",
    "",
    `*${COMPANY} HR Team*`,
  ].filter(l => l !== undefined).join("\n");

  // ── Success screen ──
  if (done) {
    const msg = isAccept ? acceptMsg : rejectMsg;
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-brand-950">
          <div className="mb-4 flex flex-col items-center text-center">
            <div className={`mb-3 flex h-14 w-14 items-center justify-center rounded-full ${isAccept ? "bg-emerald-100 dark:bg-emerald-900/30" : "bg-slate-100 dark:bg-slate-800"}`}>
              {isAccept
                ? <CheckCircle2 className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
                : <XCircle className="h-7 w-7 text-slate-500 dark:text-slate-400" />}
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {isAccept ? "Application accepted" : "Application rejected"}
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {isAccept
                ? `Notify ${firstName} now so they can prepare for their start date.`
                : `Let ${firstName} know so they can continue their search.`}
            </p>
          </div>

          {appPhone && (
            <button
              onClick={() => {
                window.open(waUrl(msg), "_blank", "noopener,noreferrer");
                logCandidateComm(appId, { type: isAccept ? "acceptance" : "rejection", label: isAccept ? "Acceptance message sent" : "Rejection message sent", sentAt: new Date().toISOString(), sentByName: identity.employeeName });
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white bg-[#25D366] hover:bg-[#1ebe5d]"
            >
              <WAIcon className="h-4 w-4" />
              {isAccept ? "Send acceptance message on WhatsApp" : "Send rejection message on WhatsApp"}
            </button>
          )}

          <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Message preview</p>
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300">{msg}</p>
          </div>

          {isAccept && (
            <button
              onClick={() => { onAccepted?.(); onClose(); }}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 py-2.5 text-sm font-bold text-white hover:bg-brand-800"
            >
              <UserPlus className="h-4 w-4" /> Create employee profile →
            </button>
          )}
          <button onClick={onClose} className="mt-2 w-full rounded-xl border border-slate-200 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
            {isAccept ? "Do this later" : appPhone ? "Done — message sent" : "Close"}
          </button>
        </div>
      </div>
    );
  }

  // ── Input screen ──
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-brand-950">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            {isAccept ? "Accept" : "Reject"} Application
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5 text-slate-400" /></button>
        </div>
        <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
          {isAccept
            ? `Confirm acceptance of ${applicantName}'s application.`
            : `Provide a reason for rejecting ${applicantName}'s application.`}
        </p>
        {isAccept && (
          <div className="mb-3 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">Start date (first day)</label>
              <input
                type="date"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-transparent dark:text-slate-100"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                min={todayISO()}
              />
              <p className="mt-1 text-[11px] text-slate-400">Included in the WA acceptance message and pre-fills the join date when creating the employee profile.</p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">Agreed monthly salary (EGP)</label>
              <input
                type="number"
                min={0}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-transparent dark:text-slate-100"
                value={agreedSalary}
                onChange={e => setAgreedSalary(e.target.value)}
                placeholder="e.g. 12000"
              />
            </div>
          </div>
        )}
        <textarea
          className="w-full min-h-[80px] resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-transparent dark:text-slate-100"
          value={feedback}
          onChange={e => setFeedback(e.target.value)}
          placeholder={isAccept ? "Optional welcome note / onboarding details..." : "Reason for rejection..."}
        />
        <div className="mt-4 flex items-center justify-end gap-2">
          <button onClick={onClose} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Cancel</button>
          <button onClick={handleSubmit} disabled={!isAccept && !feedback.trim()}
            className={`rounded-xl px-5 py-2 text-xs font-bold text-white ${isAccept ? "bg-emerald-500 hover:bg-emerald-600" : "bg-rose-500 hover:bg-rose-600"} disabled:opacity-50`}>
            {isAccept ? "Accept" : "Reject"}
          </button>
        </div>
      </div>
    </div>
  );
}


// ── Onboard Employee modal ───────────────────────────────────────────────────

function OnboardEmployeeModal({ app, onClose }: { app: JobApplication; onClose: () => void }) {
  const { employeeName: hrName } = useIdentity();
  const employees = loadEmployees();
  const [name, setName] = useState(app.fullName);
  const [email, setEmail] = useState(app.email);
  const [phone, setPhone] = useState(app.phone);
  const [address, setAddress] = useState(app.address);
  const [birthDate, setBirthDate] = useState(app.birthDate);
  const [title, setTitle] = useState(app.jobTitle);
  const [role, setRole] = useState<string>(ROLES_LIST[3]); // "Broker" — sensible default
  const [department, setDepartment] = useState<string>(DEPARTMENTS_LIST[2]); // "Sales"
  const [manager, setManager] = useState("");
  const [joined, setJoined] = useState(() => app.startDate ?? todayISO());
  const [probationEndDate, setProbationEndDate] = useState(() => addMonthsISO(3, app.startDate || undefined));
  const [employeeCode, setEmployeeCode] = useState(() => generateEmployeeCode());
  const [salary, setSalary] = useState(app.agreedSalary ? String(app.agreedSalary) : "");
  const [showSalary, setShowSalary] = useState(false);
  const [error, setError] = useState("");
  // Success state — set after employee is created
  const [created, setCreated] = useState<{ empId: string; empName: string; empCode?: string } | null>(null);
  const [docsAction, setDocsAction] = useState<"pending" | "requested" | "manual">("pending");

  function handleCreate() {
    if (!name.trim()) { setError("Name is required."); return; }
    if (!role) { setError("Role is required."); return; }
    if (!department) { setError("Department is required."); return; }
    try {
      const emp = addEmployee({
        name: name.trim(),
        role,
        department,
        status: STATUS_LIST[0],
        email: email.trim(),
        location: "",
        joined,
        title: title.trim() || undefined,
        employeeCode: employeeCode.trim() || undefined,
        salary: salary ? Number(salary) : undefined,
        showSalaryToEmployee: showSalary,
        phone: phone.trim() || undefined,
        address: address.trim() || undefined,
        manager: manager.trim() || undefined,
        birthDate: birthDate || undefined,
        probationEndDate: probationEndDate || undefined,
        photoData: app.photoData,
        idFrontData: app.idFrontData,
        idBackData: app.idBackData,
      });
      setLinkedEmployee(app.id, emp.id, emp.employeeCode, hrName);
      prefillDocsFromApplication(emp.id, hrName, {
        idFrontData: app.idFrontData,
        idBackData: app.idBackData,
        photoData: app.photoData,
        cvData: app.cvData,
        cvFileName: app.cvFileName,
      });
      setCreated({ empId: emp.id, empName: emp.name, empCode: emp.employeeCode });
    } catch {
      setError("Could not create the employee. Please check the fields and try again.");
    }
  }

  function handleSendWelcome() {
    if (!created) return;
    const token = generateWelcomeToken(created.empId);
    if (!token) return;
    const link = `${getAppBaseUrl()}/welcome/${token}`;
    const firstName = created.empName.split(" ")[0];
    const msg = buildWelcomeMessage({ firstName, jobTitle: title.trim() || undefined, welcomeLink: link });
    const waNum = (phone || "").replace(/\D/g, "");
    const intl = waNum.startsWith("0") ? `20${waNum.slice(1)}` : waNum;
    const url = `https://api.whatsapp.com/send?${intl ? `phone=${intl}&` : ""}text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    logCandidateComm(app.id, { type: "welcome", label: "Welcome link sent — account setup", sentAt: new Date().toISOString(), sentByName: hrName });
  }

  // ── Success screen ───────────────────────────────────────────────────────────
  if (created) {
    const prefilledDocs = [
      app.idFrontData && "National ID (front)",
      app.idBackData && "National ID (back)",
      app.photoData && "Personal photo",
      app.cvData && "CV / Resume",
    ].filter(Boolean) as string[];
    const expiry = (() => {
      const emps = loadEmployees();
      const emp = emps.find(e => e.id === created.empId);
      if (!emp?.welcomeTokenCreatedAt) return null;
      const d = new Date(emp.welcomeTokenCreatedAt);
      d.setDate(d.getDate() + 7);
      return d;
    })();
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl dark:bg-brand-950">
          <div className="p-7">
            <div className="mb-5 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30">
                <CheckCircle2 className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Profile created!</h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {created.empName}{created.empCode ? ` · ${created.empCode}` : ""} is now in the system.
              </p>
            </div>

            {/* Doc summary */}
            {prefilledDocs.length > 0 && (
              <div className="mb-3 rounded-xl border border-brand-100 bg-brand-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Attached from application</p>
                <ul className="space-y-1">
                  {prefilledDocs.map(d => (
                    <li key={d} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> {d}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Remaining docs — HR decides */}
            <div className="mb-4 rounded-xl border border-brand-100 bg-brand-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Still needed</p>
              <ul className="mb-3 space-y-1">
                {["Educational Certificates", "Employment Contract", "Social Insurance Form 1"].map(d => (
                  <li key={d} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                    {docsAction === "requested"
                      ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      : <div className="h-3.5 w-3.5 shrink-0 rounded-full border border-slate-300 dark:border-slate-600" />
                    }
                    {d}
                  </li>
                ))}
              </ul>
              {docsAction === "pending" && (
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      try {
                        const docs = loadEmployeeDocs(created.empId);
                        const NEEDED = ["Educational Certificates", "Employment Contract", "Social Insurance Form 1"];
                        for (const docName of NEEDED) {
                          const doc = docs.find(d => d.name === docName);
                          if (doc && doc.status === "pending") requestDoc(created.empId, doc.id, hrName);
                        }
                      } catch { /* storage unavailable */ }
                      setDocsAction("requested");
                    }}
                    className="flex-1 rounded-xl bg-brand-700 py-2 text-xs font-bold text-white hover:bg-brand-800 transition"
                  >
                    Request from employee
                  </button>
                  <button
                    onClick={() => setDocsAction("manual")}
                    className="flex-1 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition"
                  >
                    I&apos;ll upload them
                  </button>
                </div>
              )}
              {docsAction === "requested" && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400">Requests sent — employee will see them in their profile.</p>
              )}
              {docsAction === "manual" && (
                <p className="text-[11px] text-slate-400 dark:text-slate-500">Upload from their profile → HR Documents section.</p>
              )}
            </div>

            {/* Welcome link */}
            <p className="mb-3 text-[13px] text-slate-600 dark:text-slate-300">
              Send {created.empName.split(" ")[0]} their personal welcome link to set their password and log in for the first time.
            </p>
            <div className="space-y-2">
              <button
                onClick={handleSendWelcome}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] py-2.5 text-sm font-bold text-white hover:bg-[#1ebe5d] transition"
              >
                <WAIcon className="h-4 w-4" /> Send welcome link on WhatsApp
              </button>
              <PrototypeLinkNote className="justify-center" />
              {expiry && (
                <p className="text-center text-[11px] text-slate-400">Link valid until {expiry.toLocaleDateString("en", { month: "short", day: "numeric" })} · 7-day expiry</p>
              )}
              <button
                onClick={onClose}
                className="w-full rounded-xl border border-slate-200 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition"
              >
                Done — I&apos;ll send it later
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Form ─────────────────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl dark:bg-brand-950">
        <div className="flex items-center justify-between border-b border-slate-200 p-5 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-700/10 text-brand-700"><UserPlus className="h-5 w-5" /></div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Create Employee Profile</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Onboarding {app.fullName} — fields are prefilled from the application.</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5 text-slate-400" /></button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <OnboardField label="Full name *" value={name} onChange={setName} />
            <OnboardField label="Employee code" value={employeeCode} onChange={setEmployeeCode} />
            <OnboardField label="Email" type="email" value={email} onChange={setEmail} />
            <OnboardField label="Phone" value={phone} onChange={setPhone} />
            <OnboardField label="Job title" value={title} onChange={setTitle} />
            <OnboardSelect label="Role *" value={role} onChange={setRole} options={ROLES_LIST as unknown as string[]} />
            <OnboardSelect label="Department *" value={department} onChange={setDepartment} options={DEPARTMENTS_LIST as unknown as string[]} />
            <OnboardSelect label="Manager" value={manager} onChange={setManager} options={["", ...employees.map(e => e.name)]} />
            <OnboardField label="Joined" type="date" value={joined} onChange={v => { setJoined(v); setProbationEndDate(addDaysISO(90, v || undefined)); }} />
            <OnboardField label="Probation ends" type="date" value={probationEndDate} onChange={setProbationEndDate} />
            <OnboardField label="Date of birth" type="date" value={birthDate} onChange={setBirthDate} />
            <div className="sm:col-span-2">
              <OnboardField label="Address" value={address} onChange={setAddress} />
            </div>
            <OnboardField label="Monthly salary (EGP)" type="number" value={salary} onChange={setSalary} />
            <label className="flex items-center gap-2 pt-6 text-sm text-slate-700 dark:text-slate-200">
              <input type="checkbox" checked={showSalary} onChange={e => setShowSalary(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-700" />
              Show salary on employee&apos;s own profile
            </label>
          </div>
          {error && <p className="mt-3 text-sm font-medium text-rose-600">{error}</p>}
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 p-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            After saving, you&apos;ll be able to send the welcome link directly from here.
          </p>
          <div className="flex items-center justify-end gap-2">
            <button onClick={onClose} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Cancel</button>
            <button onClick={handleCreate} className="flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2 text-xs font-bold text-white hover:bg-brand-700/90">
              <UserPlus className="h-3.5 w-3.5" /> Create Employee Profile
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function OnboardField({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-transparent dark:text-slate-100" />
    </div>
  );
}

function OnboardSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">{label}</label>
      <select value={value} onChange={e => onChange(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-transparent dark:text-slate-100">
        {options.map(o => <option key={o} value={o}>{o || "— none —"}</option>)}
      </select>
    </div>
  );
}
