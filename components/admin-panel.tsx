"use client";

import { todayISO } from "@/lib/format";
import { ResetLinkDialog } from "@/components/reset-link-dialog";
import { useEffect, useState } from "react";
import { getPosition, isShortMapsLink, loadOffice, parseCoordinates, loadUnlocks, saveOffice, saveUnlocks, type GeoFailure } from "@/lib/office-location";
import { loadAssessmentLocks, unlockAssessment, loadDailyTasks, onCRMChanged, type AssessmentLock, type KnowledgeTaskData, type DailyTask } from "@/lib/crm-store";
import { deleteVisit, loadRequests, onRequestsChanged, type VisitRequest } from "@/lib/requests-store";
import { loadWorkSchedule, saveWorkSchedule, addHoliday, removeHoliday, resetHolidays, DEFAULT_SCHEDULE, DAY_NAMES_FULL, formatDayHours, loadHolidayNotices, sendHolidayNotice, deleteHolidayNotice, canShiftToThursday, nextThursdayFrom, shiftHolidayToThursday, shiftHolidayToDate, type WorkSchedule, type DaySchedule, type DeductionRule, type SaturdayOffRule, type PublicHoliday, type HolidayNotice } from "@/lib/work-schedule";
import { postAnnouncement, deleteAnnouncement, loadAnnouncements } from "@/lib/announcements-store";
import { useIdentity } from "@/components/identity-context";
import { Activity, Bell, Check, ChevronDown, ChevronUp, Clock, Download, Filter, KeyRound, Lock, MapPin, Plus, RefreshCw, Search, Shield, Trash2, Unlock, UserCheck, UserX, Users, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DatePicker } from "@/components/ui/date-picker";
import { zones as defaultZones, attendanceUnlocks as defaultUnlocks } from "@/lib/mock-data";
import { loadEmployees, saveEmployees, addEmployee, updateEmployee, deleteEmployee, generateWelcomeToken, setEmployeePassword, hasLoginCredential, ROLES_LIST, DEPARTMENTS_LIST, STATUS_LIST, type Employee } from "@/lib/employees-store";
import { scorePassword, describeIssue, MIN_LENGTH } from "@/lib/password-policy";
import { logAuthEvent } from "@/lib/auth-audit";
import { logAuditEvent, loadAuditLog, type AuditEntry, type AuditCategory } from "@/lib/audit-log";
import { HRRequestsHistory } from "@/components/hr-requests-history";
import { addDepartment, deleteDepartment, loadDepartments, onDepartmentsChanged, saveDepartment, type Department } from "@/lib/departments-store";
import { AnnouncementsWorkspace } from "@/components/announcements-workspace";
import { PERMISSION_DEFS, DEFAULT_PERMISSIONS, hasPermission, loadPermissions, savePermissions, loadRoles, saveRoles } from "@/lib/permissions-store";
import { EmployeeProfile } from "@/components/employee-profile";

type Tab = "zones" | "locks" | "permissions" | "users" | "departments" | "projects" | "audit";

const ADMIN_TABS: [Tab, string][] = [["zones", "Zones"], ["locks", "Locks"], ["permissions", "Roles"], ["users", "Users"], ["departments", "Departments"], ["projects", "Projects in Market"], ["audit", "Audit Trail"]];

export function AdminPanel() {
  const { employeeRole } = useIdentity();
  // Zones are behind the Admin › Roles switch "Manage zones".
  const visibleTabs = ADMIN_TABS.filter(([key]) => key !== "zones" || hasPermission(employeeRole, "manage_zones"));
  const [requested, setTab] = useState<Tab>("zones");
  const tab: Tab = visibleTabs.some(([key]) => key === requested) ? requested : visibleTabs[0][0];

  // Honor ?tab=<key> on first mount so notifications and inbound links can land on a specific tab.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const q = new URLSearchParams(window.location.search).get("tab");
    if (q && ADMIN_TABS.some(([key]) => key === q)) setTab(q as Tab);
  }, []);

  return (
    <div>
      {/* Tab bar */}
      <div className="mb-6 flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-[#DCE9E6] bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900 w-fit">
        {visibleTabs.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${tab === key ? "bg-[#0B4F4B] text-white shadow-sm" : "text-slate-500 hover:text-[#0B4F4B] dark:text-slate-400"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "zones" && <ZonesTab />}
      {tab === "locks" && <LocksTab />}
      {tab === "permissions" && <PermissionsTab />}
      {tab === "users" && <UsersTab />}
      {tab === "departments" && <DepartmentsTab />}
      {tab === "projects" && <KnowledgeSubmissionsTab />}
      {tab === "audit" && <AuditTrailTab />}
    </div>
  );
}

/* ── Holidays ── */
const KIND_LABEL: Record<PublicHoliday["kind"], string> = { civil: "Civil", islamic: "Islamic", coptic: "Coptic" };
const KIND_COLOR: Record<PublicHoliday["kind"], string> = {
  civil:   "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200",
  islamic: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  coptic:  "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200",
};

const FULL_ACCESS_ROLES = new Set(["CEO / Owner", "Sales Manager", "Operations Admin", "Finance"]);

export function HolidaysTab() {
  const identity = useIdentity();
  const hasFullAccess = FULL_ACCESS_ROLES.has(identity.employeeRole);

  const [schedule, setSchedule] = useState<WorkSchedule | null>(null);
  const [notices, setNotices] = useState<HolidayNotice[]>([]);
  const [form, setForm] = useState({ date: "", name: "", kind: "civil" as PublicHoliday["kind"] });
  const [err, setErr] = useState("");
  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const [confirmNotice, setConfirmNotice] = useState<PublicHoliday | null>(null);
  const [shiftTarget, setShiftTarget] = useState<{ holiday: PublicHoliday; newDate: string } | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null); // holidayDate to revoke
  const [showInfo, setShowInfo] = useState(false);

  useEffect(() => { setSchedule(loadWorkSchedule()); setNotices(loadHolidayNotices()); }, []);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (confirmRevoke) { setConfirmRevoke(null); return; }
      if (shiftTarget) { setShiftTarget(null); return; }
      if (confirmNotice) { setConfirmNotice(null); return; }
    };
    if (confirmNotice || shiftTarget || confirmRevoke) window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [confirmNotice, shiftTarget, confirmRevoke]);

  function refresh() { setSchedule(loadWorkSchedule()); setNotices(loadHolidayNotices()); }

  function handleAdd() {
    if (!form.date) { setErr("Date is required."); return; }
    if (!form.name.trim()) { setErr("Name is required."); return; }
    addHoliday({ date: form.date, name: form.name.trim(), kind: form.kind });
    setSelectedYear(form.date.slice(0, 4));
    setForm({ date: "", name: "", kind: "civil" });
    setErr("");
    refresh();
  }

  function handleRemove(date: string) { removeHoliday(date); deleteHolidayNotice(date); refresh(); }

  function handleReset() {
    if (!confirm("Reset to default Egyptian holidays? Any custom holidays will be lost.")) return;
    resetHolidays(); refresh();
  }

  function openShift(h: PublicHoliday) {
    // Pre-fill with next Thursday if eligible, otherwise tomorrow
    const thuDate = canShiftToThursday(h) ? nextThursdayFrom(h.date) : "";
    setShiftTarget({ holiday: h, newDate: thuDate });
  }

  function handleConfirmShift() {
    if (!shiftTarget || !shiftTarget.newDate) return;
    shiftHolidayToDate(shiftTarget.holiday, shiftTarget.newDate);
    setShiftTarget(null);
    refresh();
  }

  function handleConfirmSendNotice() {
    if (!confirmNotice) return;
    const sentAt = new Date().toISOString();
    // Save bell-notification record (shows within 3 days of holiday)
    sendHolidayNotice({
      holidayDate: confirmNotice.date,
      holidayName: confirmNotice.name,
      sentAt,
      sentById: identity.employeeId,
      sentByName: identity.employeeName,
    });
    // Post as a real Announcement so it appears in the Home page panel
    const dateLabel = new Date(confirmNotice.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    postAnnouncement({
      title: `Holiday: ${confirmNotice.name}`,
      body: `${dateLabel} is a public holiday. No attendance deductions apply.`,
      priority: "normal",
      pinned: false,
      postedBy: identity.employeeName,
      audience: "all",
      targetIds: [],
    });
    setConfirmNotice(null);
    refresh();
  }

  function handleRevokeNotice(date: string) {
    setConfirmRevoke(date);
  }

  function doRevoke() {
    if (!confirmRevoke) return;
    deleteHolidayNotice(confirmRevoke);
    const name = schedule?.holidays.find(h => h.date === confirmRevoke)?.name ?? "";
    if (name) {
      loadAnnouncements()
        .filter(a => a.title === `Holiday: ${name}`)
        .forEach(a => deleteAnnouncement(a.id));
    }
    setConfirmRevoke(null);
    refresh();
  }

  if (!schedule) return null;

  const years = [...new Set(schedule.holidays.map(h => h.date.slice(0, 4)))].sort();
  const activeYear = years.includes(selectedYear) ? selectedYear : (years[0] ?? selectedYear);
  const visibleHolidays = schedule.holidays.filter(h => h.date.startsWith(activeYear));
  const todayMs = new Date(new Date().toDateString()).getTime();

  // Holidays within 3 days with no notice sent — need confirmation
  const pendingConfirmation = hasFullAccess
    ? schedule.holidays.filter(h => {
        if (notices.some(n => n.holidayDate === h.date)) return false;
        const diff = Math.round((new Date(h.date + "T00:00:00").getTime() - todayMs) / 86400000);
        return diff >= 0 && diff <= 3;
      })
    : [];

  return (
    <div className="space-y-5 p-6">
      {/* Pending confirmation banner */}
      {pendingConfirmation.length > 0 && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">Holiday announcement needed</p>
          </div>
          {pendingConfirmation.map(h => {
            const diff = Math.round((new Date(h.date + "T00:00:00").getTime() - todayMs) / 86400000);
            const when = diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : `in ${diff} days`;
            return (
              <div key={h.date} className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{h.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {new Date(h.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · <span className="font-medium text-amber-600 dark:text-amber-400">{when}</span>
                  </p>
                </div>
                <button onClick={() => setConfirmNotice(h)}
                  className="flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition">
                  <Bell className="h-3.5 w-3.5" /> Confirm & Send
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Header row */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Public Holidays</h2>
          <p className="text-sm text-slate-500 mt-0.5">Holidays are treated as non-working days — no delay deductions apply.</p>
        </div>
        <button onClick={handleReset} className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
          <RefreshCw className="h-3.5 w-3.5" /> Reset to defaults
        </button>
      </div>

      {/* Info panel — collapsible */}
      <div className="rounded-2xl border border-[#DCE9E6] dark:border-slate-700 bg-[#F5F8F7] dark:bg-slate-800/60 overflow-hidden">
        <button
          onClick={() => setShowInfo(v => !v)}
          className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-[#DCE9E6]/40 dark:hover:bg-slate-700/40 transition"
        >
          <span className="flex items-center gap-1.5"><Bell className="h-3.5 w-3.5 text-[#0B4F4B] dark:text-[#8FD4C6]" /> How notifications &amp; reschedule work</span>
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showInfo ? "rotate-180" : ""}`} />
        </button>
        {showInfo && (
          <div className="border-t border-[#DCE9E6] dark:border-slate-700 px-4 pb-4 pt-3 space-y-3 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-start gap-2.5">
              <Bell className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0B4F4B] dark:text-[#8FD4C6]" />
              <div>
                <p className="font-semibold text-slate-800 dark:text-slate-100">Automatic notifications</p>
                <p className="mt-0.5 leading-relaxed text-slate-500 dark:text-slate-400">
                  Within <strong className="text-slate-700 dark:text-slate-200">3 days</strong> of a holiday, full-access users see a confirmation alert in their bell. Once confirmed, all employees receive a notification via the bell and the Home page announcements panel — visible until the holiday passes.
                </p>
              </div>
            </div>
            <div className="border-t border-[#DCE9E6] dark:border-slate-700" />
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 text-sm font-bold text-amber-500">⇄</span>
              <div>
                <p className="font-semibold text-slate-800 dark:text-slate-100">Reschedule</p>
                <p className="mt-0.5 leading-relaxed text-slate-500 dark:text-slate-400">
                  Moves the holiday to any date you choose. Per <strong className="text-slate-700 dark:text-slate-200">Egyptian Labor Law</strong>, non-Islamic holidays falling on a weekday (Sun–Wed) may be observed on the nearest <strong className="text-slate-700 dark:text-slate-200">Thursday</strong> — the date picker pre-fills Thursday for eligible holidays. Any previously sent notification is <strong className="text-slate-700 dark:text-slate-200">removed</strong> automatically.
                </p>
              </div>
            </div>
            <div className="border-t border-[#DCE9E6] dark:border-slate-700" />
            <div className="flex items-start gap-2.5">
              <Bell className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
              <div>
                <p className="font-semibold text-slate-800 dark:text-slate-100">Notify button</p>
                <p className="mt-0.5 leading-relaxed text-slate-500 dark:text-slate-400">
                  Sends the announcement <strong className="text-slate-700 dark:text-slate-200">immediately</strong>. After confirming, the row shows a <strong className="text-rose-500">Revoke</strong> button to remove the notice from all employee feeds.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Main card: year selector + table + add form */}
      <div className="rounded-2xl border border-[#DCE9E6] dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">

        {/* Year selector bar */}
        <div className="flex items-center gap-1 border-b border-[#DCE9E6] dark:border-slate-700 px-4 py-3 bg-slate-50 dark:bg-slate-800/50">
          {years.map(yr => (
            <button key={yr} onClick={() => setSelectedYear(yr)}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${activeYear === yr ? "bg-[#0B4F4B] text-white" : "text-slate-500 hover:text-[#0B4F4B] dark:text-slate-400"}`}>
              {yr}
              <span className="ml-1.5 text-[10px] font-normal opacity-70">
                {schedule.holidays.filter(h => h.date.startsWith(yr)).length}
              </span>
            </button>
          ))}
          {years.length === 0 && <span className="text-sm text-slate-400">No holidays yet</span>}
        </div>

        {/* Table */}
        {visibleHolidays.length > 0 ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#DCE9E6] dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                <th className="px-5 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-400 w-28">Date</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">Day</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">Holiday</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">Type</th>
                <th className="px-5 py-2.5 text-right text-xs font-semibold uppercase tracking-wide text-slate-400">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
              {visibleHolidays.map(h => {
                const notice = notices.find(n => n.holidayDate === h.date);
                return (
                  <tr key={h.date} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                    <td className="px-5 py-3 font-mono text-xs text-slate-500">{h.date}</td>
                    <td className="px-3 py-3 text-slate-600 dark:text-slate-300">
                      {new Date(h.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                    </td>
                    <td className="px-3 py-3 font-medium text-slate-800 dark:text-slate-200">{h.name}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${KIND_COLOR[h.kind]}`}>{KIND_LABEL[h.kind]}</span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-2">
                        {/* Reschedule — available on all holidays */}
                        <button onClick={() => openShift(h)} title="Reschedule holiday to a different date"
                          className="flex items-center gap-1 rounded-lg border border-amber-200 dark:border-amber-800 px-2 py-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/30 transition">
                          ⇄ Reschedule
                        </button>
                        {/* Send / revoke notice */}
                        {hasFullAccess && (
                          notice ? (
                            <button onClick={() => handleRevokeNotice(h.date)} title={`Revoke notice sent by ${notice.sentByName}`}
                              className="flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800 px-2 py-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition">
                              <Bell className="h-3 w-3" /> Revoke
                            </button>
                          ) : (
                            <button onClick={() => setConfirmNotice(h)} title="Send holiday notice to all employees"
                              className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400 hover:border-[#0B4F4B] hover:text-[#0B4F4B] dark:hover:text-teal-400 transition">
                              <Bell className="h-3 w-3" /> Notify
                            </button>
                          )
                        )}
                        <button onClick={() => handleRemove(h.date)} className="text-slate-300 hover:text-rose-500 dark:text-slate-600 dark:hover:text-rose-400 transition">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="py-10 text-center text-sm text-slate-400">No holidays for {activeYear}.</div>
        )}

        {/* Add holiday form at the bottom */}
        <div className="border-t border-[#DCE9E6] dark:border-slate-700 px-5 py-4 bg-slate-50/60 dark:bg-slate-800/30">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-3">Add holiday</p>
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-slate-500">Date</label>
              <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] transition" />
            </div>
            <div className="flex flex-col gap-1 flex-1 min-w-[180px]">
              <label className="text-xs text-slate-500">Name</label>
              <input type="text" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Eid al-Fitr"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] transition" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-slate-500">Type</label>
              <select value={form.kind} onChange={e => setForm(f => ({ ...f, kind: e.target.value as PublicHoliday["kind"] }))}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] transition">
                <option value="civil">Civil</option>
                <option value="islamic">Islamic</option>
                <option value="coptic">Coptic</option>
              </select>
            </div>
            <button onClick={handleAdd} className="flex items-center gap-1.5 rounded-xl bg-[#0B4F4B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#063C39] transition">
              <Plus className="h-4 w-4" /> Add
            </button>
          </div>
          {err && <p className="mt-2 text-xs text-rose-600">{err}</p>}
        </div>
      </div>

      {/* Confirmation modal — Send Holiday Notice */}
      {/* Revoke notice confirmation modal */}
      {confirmRevoke && (() => {
        const hName = schedule?.holidays.find(h => h.date === confirmRevoke)?.name ?? confirmRevoke;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-[#DCE9E6] dark:border-slate-700 p-6 w-full max-w-sm mx-4">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-white text-base">Revoke Holiday Notice</h3>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Remove the notification for <strong className="text-slate-700 dark:text-slate-200">{hName}</strong>?
                  </p>
                </div>
                <button onClick={() => setConfirmRevoke(null)} className="text-slate-400 hover:text-slate-600 ml-4 flex-shrink-0">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="rounded-xl border border-rose-100 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 mb-5">
                <p className="text-xs leading-relaxed text-rose-700 dark:text-rose-300">
                  Employees will <strong>immediately</strong> lose access to this holiday notification in their bell and the Home page announcements panel. This action cannot be undone — you will need to send a new notice if required.
                </p>
              </div>
              <div className="flex gap-3 justify-end">
                <button onClick={() => setConfirmRevoke(null)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                  Cancel
                </button>
                <button onClick={doRevoke}
                  className="rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition flex items-center gap-1.5">
                  <Bell className="h-4 w-4" /> Revoke Notice
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Shift holiday date modal */}
      {shiftTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-[#DCE9E6] dark:border-slate-700 p-6 w-full max-w-sm mx-4">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white text-base">Reschedule Holiday</h3>
                <p className="text-sm text-slate-500 mt-0.5">Moving <strong className="text-slate-700 dark:text-slate-300">{shiftTarget.holiday.name}</strong> from {shiftTarget.holiday.date}</p>
              </div>
              <button onClick={() => setShiftTarget(null)} className="text-slate-400 hover:text-slate-600 ml-4 flex-shrink-0">
                <X className="h-5 w-5" />
              </button>
            </div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">New date</label>
            <input
              type="date"
              value={shiftTarget.newDate}
              onChange={e => setShiftTarget(p => p ? { ...p, newDate: e.target.value } : p)}
              className="w-full rounded-xl border border-[#DCE9E6] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            {shiftTarget.newDate && (
              <p className="mt-1.5 text-xs text-slate-400">
                {new Date(shiftTarget.newDate + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
              </p>
            )}
            <div className="flex gap-3 justify-end mt-5">
              <button onClick={() => setShiftTarget(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                Cancel
              </button>
              <button onClick={handleConfirmShift} disabled={!shiftTarget.newDate || shiftTarget.newDate === shiftTarget.holiday.date}
                className="rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-40 px-4 py-2 text-sm font-semibold text-white transition">
                Confirm Reschedule
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-[#DCE9E6] dark:border-slate-700 p-6 w-full max-w-md mx-4">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white text-base">Send Holiday Notice</h3>
                <p className="text-sm text-slate-500 mt-0.5">Employees will see a bell notification immediately and it stays visible until the holiday passes.</p>
              </div>
              <button onClick={() => setConfirmNotice(null)} className="text-slate-400 hover:text-slate-600 ml-4 flex-shrink-0">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="rounded-xl border border-[#DCE9E6] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4 mb-5 space-y-1">
              <div className="flex items-center gap-2">
                <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${KIND_COLOR[confirmNotice.kind]}`}>{KIND_LABEL[confirmNotice.kind]}</span>
              </div>
              <p className="font-semibold text-slate-900 dark:text-white">{confirmNotice.name}</p>
              <p className="text-sm text-slate-500">
                {new Date(confirmNotice.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
              </p>
              <p className="text-xs text-slate-400 pt-1">
                Urgent badge (unread) during the last <strong className="text-slate-600 dark:text-slate-300">3 days</strong> before the holiday.
              </p>
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setConfirmNotice(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                Cancel
              </button>
              <button onClick={handleConfirmSendNotice}
                className="rounded-xl bg-[#0B4F4B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#063C39] transition flex items-center gap-1.5">
                <Bell className="h-4 w-4" /> Send Notice
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Office & Schedule (merged) ── */
export function OfficeScheduleTab() {
  return (
    <div className="space-y-10">
      <OfficeTab />
      <div className="border-t border-[#DCE9E6] dark:border-slate-800" />
      <ScheduleTab />
    </div>
  );
}

/* ── Locks (combined Attendance + Assessment) ── */
const LOCK_TYPES = [["attendance", "Attendance Locks"], ["assessment", "Assessment Locks"]] as const;
type LockType = typeof LOCK_TYPES[number][0];

function LocksTab() {
  const { employeeRole } = useIdentity();
  // Attendance locks are behind the Admin › Roles switch "Unlock employee attendance".
  const visibleTypes = LOCK_TYPES.filter(([key]) => key !== "attendance" || hasPermission(employeeRole, "unlock_attendance"));
  const [requested, setLockType] = useState<LockType>("attendance");
  const lockType: LockType = visibleTypes.some(([key]) => key === requested) ? requested : visibleTypes[0][0];
  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-base font-semibold text-slate-950 dark:text-white">Locks</h2>
        <p className="mt-1 text-sm text-slate-500">Manage attendance location overrides and assessment locks.</p>
      </div>
      <div className="flex gap-1 w-fit rounded-xl border border-[#DCE9E6] bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
        {visibleTypes.map(([key, label]) => (
          <button key={key} onClick={() => setLockType(key)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${lockType === key ? "bg-[#0B4F4B] text-white shadow-sm" : "text-slate-500 hover:text-[#0B4F4B] dark:text-slate-400"}`}>
            {label}
          </button>
        ))}
      </div>
      {lockType === "attendance" && <AttendanceTab embedded />}
      {lockType === "assessment" && <AssessmentLocksTab embedded />}
    </div>
  );
}

/* ── Assessment Locks ── */
function AssessmentLocksTab({ embedded }: { embedded?: boolean }) {
  const [locks, setLocks] = useState<AssessmentLock[]>([]);

  function refresh() { setLocks(loadAssessmentLocks()); }

  useEffect(() => { refresh(); }, []);

  function handleUnlock(lock: AssessmentLock) {
    unlockAssessment(lock.employeeId, lock.taskId, lock.date);
    refresh();
  }

  function formatLockedAt(iso: string | undefined) {
    if (!iso) return "Unknown time";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "Unknown time";
    return d.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit", hour12: true });
  }

  function formatDate(iso: string) {
    const d = new Date(`${iso}T00:00`);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  }

  const sorted = [...locks].sort((a, b) => (b.lockedAt ?? "").localeCompare(a.lockedAt ?? ""));

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Locked Assessments</h2>
          <p className="mt-1 text-sm text-slate-500">Users whose priority assessment was locked because they switched apps or tabs mid-task. Unlock to allow them to retry.</p>
        </div>
        <button onClick={refresh} className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[#DCE9E6] px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-[#0B4F4B] hover:text-[#0B4F4B] dark:border-slate-700 dark:text-slate-300">
          <RefreshCw className="h-3 w-3" /> Refresh
        </button>
      </div>

      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DCE9E6] py-10 text-center dark:border-slate-700">
          <Lock className="mx-auto mb-3 h-8 w-8 text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-medium text-slate-500">No locked assessments</p>
          <p className="mt-1 text-xs text-slate-400">All users are free to submit their assessments.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#DCE9E6] dark:border-slate-800">
          {sorted.map((lock, idx) => (
            <div key={`${lock.employeeId}-${lock.taskId}-${lock.date}`}
              className={`flex items-center gap-4 px-5 py-4 ${idx < sorted.length - 1 ? "border-b border-[#DCE9E6] dark:border-slate-800" : ""}`}>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-950">
                <Lock className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {lock.employeeName || lock.employeeId}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lock.taskLabel || lock.taskId} · {formatDate(lock.date)}
                </p>
                <p className="text-xs text-rose-500">
                  Left screen at {formatLockedAt(lock.lockedAt)}
                </p>
              </div>
              <button
                onClick={() => handleUnlock(lock)}
                className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[#DCE9E6] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B4F4B] transition hover:border-[#0B4F4B] hover:bg-[#E8F3F1] dark:border-slate-700 dark:bg-slate-900 dark:text-[#8FD4C6] dark:hover:border-[#2E7D76] dark:hover:bg-[#0B2927]"
              >
                <Unlock className="h-3 w-3" /> Unlock
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Meetings ── */
/* ── Knowledge Submissions ── */
function KnowledgeSubmissionsTab() {
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filterEmp, setFilterEmp] = useState("all");
  const [filterDate, setFilterDate] = useState("");

  function refresh() {
    setTasks(loadDailyTasks().filter(t => t.taskType === "knowledge").sort((a, b) => b.completedAt.localeCompare(a.completedAt)));
  }

  useEffect(() => {
    refresh();
    return onCRMChanged(refresh);
  }, []);

  function fmtDate(iso: string) {
    const d = new Date(`${iso}T00:00`);
    return isNaN(d.getTime()) ? iso : d.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  }

  function fmtTime(iso: string) {
    return new Date(iso).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" });
  }

  const empNames = Array.from(new Set(tasks.map(t => t.employeeName))).sort();
  const filtered = tasks.filter(t => {
    if (filterEmp !== "all" && t.employeeName !== filterEmp) return false;
    if (filterDate && t.date !== filterDate) return false;
    return true;
  });

  const FIELD_LABELS: [keyof import("@/lib/crm-store").ProjectAssessment, string][] = [
    ["projectName", "Project Name"],
    ["companyName", "Company Name"],
    ["previousWork", "Previous Projects / Owner History"],
    ["location", "Location"],
    ["projectArea", "Project Acres"],
    ["projectDetails", "Project Details & Facilities"],
    ["unitTable", "Unit Types, Built up Areas & Prices"],
    ["paymentPlan", "Payment Plan"],
    ["finishingType", "Finishing Type"],
    ["construction", "Construction"],
    ["deliveryDate", "Delivery Date"],
    ["maintenance", "Maintenance"],
    ["investorType", "Engineering Consultant"],
    ["managementAndOperations", "Management & Operations"],
    ["termsOfContract", "Terms of Operating Contract"],
    ["sellingPoints", "Selling Points"],
    ["weaknessPoints", "Weakness Points"],
    ["additionalNotes", "Additional Notes"],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Projects in Market — All Submissions</h2>
          <p className="mt-1 text-sm text-slate-500">{filtered.length} submission{filtered.length !== 1 ? "s" : ""} across all employees.</p>
        </div>
        <button onClick={refresh} className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[#DCE9E6] px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-[#0B4F4B] hover:text-[#0B4F4B] dark:border-slate-700 dark:text-slate-300">
          <RefreshCw className="h-3 w-3" /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <select
          value={filterEmp}
          onChange={e => setFilterEmp(e.target.value)}
          className="rounded-xl border border-[#DCE9E6] bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="all">All employees</option>
          {empNames.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
        <DatePicker value={filterDate} onChange={setFilterDate} className="w-48" />
        {filterDate && (
          <button onClick={() => setFilterDate("")} className="rounded-xl border border-[#DCE9E6] px-3 py-2 text-xs font-semibold text-slate-500 hover:text-[#0B4F4B] dark:border-slate-700">
            Clear date
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DCE9E6] py-10 text-center dark:border-slate-700">
          <p className="text-sm font-medium text-slate-500">No submissions found</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(task => {
            const kd = task.data as KnowledgeTaskData;
            const isOpen = expandedId === task.id;
            const isVoice = !!kd.voiceNoteTranscript;
            const rows = isVoice ? [] : FIELD_LABELS
              .map(([k, label]) => [label, kd.assessment?.[k]] as [string, string])
              .filter(([, v]) => v);

            return (
              <div key={task.id} className="overflow-hidden rounded-2xl border border-[#DCE9E6] bg-white dark:border-slate-700 dark:bg-slate-900">
                <button
                  onClick={() => setExpandedId(isOpen ? null : task.id)}
                  className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-[#F5F8F7] dark:hover:bg-slate-800/50"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950">
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900 dark:text-white">
                      {isVoice ? "Voice note" : (kd.assessment?.projectName || "—")}
                      {!isVoice && kd.assessment?.companyName && (
                        <span className="ml-2 font-normal text-slate-500">· {kd.assessment.companyName}</span>
                      )}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                      <span>{task.employeeName}</span>
                      <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{fmtDate(task.date)} · {fmtTime(task.completedAt)}</span>
                      {isVoice && <span className="rounded-full bg-blue-100 px-2 py-0.5 font-semibold text-blue-600 dark:bg-blue-950 dark:text-blue-300">Voice</span>}
                    </div>
                  </div>
                  {isOpen ? <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" /> : <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />}
                </button>

                {isOpen && (
                  <div className="border-t border-[#DCE9E6] px-5 py-4 dark:border-slate-700">
                    {isVoice ? (
                      <div>
                        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Voice note · {kd.voiceNoteLanguage === "ar" ? "Arabic" : "English"}
                        </p>
                        <p className="leading-6 text-slate-700 dark:text-slate-200" dir={kd.voiceNoteLanguage === "ar" ? "rtl" : "ltr"}>
                          {kd.voiceNoteTranscript}
                        </p>
                      </div>
                    ) : (
                      <div className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                        {rows.map(([label, value]) => (
                          <div key={label} className="flex gap-2">
                            <span className="shrink-0 font-semibold text-slate-500">{label}:</span>
                            <span className="text-slate-700 dark:text-slate-200">{value}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MeetingsTab() {
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  function refresh() { setVisits(loadRequests().visits); }

  useEffect(() => {
    refresh();
    return onRequestsChanged(refresh);
  }, []);

  function handleDelete(id: string) {
    deleteVisit(id);
    setConfirmId(null);
  }

  function fmtDate(iso: string) {
    const d = new Date(`${iso}T00:00`);
    return isNaN(d.getTime()) ? iso : d.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" });
  }

  const sorted = [...visits].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">All Meetings</h2>
          <p className="mt-1 text-sm text-slate-500">View and delete submitted meeting records across all employees.</p>
        </div>
        <button onClick={refresh} className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[#DCE9E6] px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-[#0B4F4B] hover:text-[#0B4F4B] dark:border-slate-700 dark:text-slate-300">
          <RefreshCw className="h-3 w-3" /> Refresh
        </button>
      </div>

      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DCE9E6] py-10 text-center dark:border-slate-700">
          <p className="text-sm font-medium text-slate-500">No meetings recorded yet</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#DCE9E6] dark:border-slate-800">
          {sorted.map((v, idx) => (
            <div key={v.id}
              className={`flex items-start gap-4 px-5 py-4 ${idx < sorted.length - 1 ? "border-b border-[#DCE9E6] dark:border-slate-800" : ""}`}>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{v.clientName}</p>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${v.status === "approved" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : v.status === "rejected" ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300" : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"}`}>
                    {v.status === "approved" ? "Approved" : v.status === "rejected" ? "Rejected" : "Pending"}
                  </span>
                </div>
                <p className="text-xs text-slate-500">{v.projectName}{v.meetingLocation ? ` · ${v.meetingLocation}` : ""}</p>
                <p className="mt-0.5 text-xs text-slate-400">{v.employeeName} · {fmtDate(v.date ?? "")} {v.time ? `· ${v.time}` : ""}</p>
                {v.notes && <p className="mt-1 text-xs text-slate-400 italic">{v.notes}</p>}
              </div>
              {confirmId === v.id ? (
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-xs text-slate-500">Delete?</span>
                  <button onClick={() => handleDelete(v.id)} className="rounded-lg bg-rose-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-600">Yes</button>
                  <button onClick={() => setConfirmId(null)} className="rounded-lg border border-[#DCE9E6] px-2.5 py-1 text-xs font-semibold text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300">No</button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmId(v.id)}
                  className="shrink-0 rounded-xl border border-[#DCE9E6] p-1.5 text-slate-400 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-500 dark:border-slate-700 dark:hover:border-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Office location ── */
const inputClass = "w-full rounded-xl border border-[#DCE9E6] bg-transparent px-3.5 py-2.5 text-sm outline-none transition focus:border-[#0B4F4B] dark:border-slate-700";

function OfficeTab() {
  const [name, setName] = useState("");
  const [radius, setRadius] = useState("150");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [link, setLink] = useState("");
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [isSet, setIsSet] = useState(false);

  useEffect(() => {
    const saved = loadOffice();
    setName(saved.name);
    setRadius(saved.radius);
    if (saved.mapsLink) setLink(saved.mapsLink);
    if (saved.lat !== undefined && saved.lng !== undefined) {
      setLat(String(saved.lat));
      setLng(String(saved.lng));
      setIsSet(true);
    }
  }, []);

  function readLink(value: string) {
    setLink(value);
    if (!value.trim()) return setMessage(null);
    const found = parseCoordinates(value);
    if (found) {
      setLat(found.lat.toFixed(6));
      setLng(found.lng.toFixed(6));
      setAccuracy(null);
      setMessage({ tone: "ok", text: "Coordinates found in the link. Check the point on the map, then save." });
    } else if (isShortMapsLink(value)) {
      setMessage({ tone: "error", text: "Short links hide the location. Open the link, then copy the full address from the browser's address bar and paste that here." });
    } else {
      setMessage({ tone: "error", text: "No coordinates found. Paste the full Google Maps link of the pinned office, or type latitude and longitude." });
    }
  }

  async function useHere() {
    setBusy(true);
    setMessage(null);
    try {
      const fix = await getPosition();
      setLat(fix.lat.toFixed(6));
      setLng(fix.lng.toFixed(6));
      setAccuracy(fix.accuracy);
      setMessage({ tone: "ok", text: "Location read. Check it on the map, then save." });
    } catch (failure) {
      const reason = failure as GeoFailure;
      setMessage({ tone: "error", text: reason === "denied" ? "Location is turned off for this site. Allow it in the browser, or type the coordinates." : "Could not read your location. Type the coordinates instead." });
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const latitude = Number(lat);
    const longitude = Number(lng);
    const metres = Number(radius);
    if (!name.trim()) return setMessage({ tone: "error", text: "Enter a name for the office." });
    if (lat.trim() === "" || lng.trim() === "" || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return setMessage({ tone: "error", text: "Enter valid coordinates, for example 29.9285 and 30.9188." });
    if (!Number.isFinite(metres) || metres < 20 || metres > 2000) return setMessage({ tone: "error", text: "Radius must be between 20 and 2000 metres." });
    saveOffice({ name: name.trim(), radius: String(Math.round(metres)), lat: latitude, lng: longitude, mapsLink: link.trim() || undefined });
    setIsSet(true);
    setMessage({ tone: "ok", text: "Saved. Check-in now uses this location." });
  }

  const hasPoint = lat.trim() !== "" && lng.trim() !== "" && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));

  return (
    <div className="rounded-3xl border border-[#DCE9E6] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3 border-b border-[#DCE9E6] px-6 py-5 dark:border-slate-800">
        <div>
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">Office location</h2>
          <p className="mt-0.5 text-sm text-slate-500">Employees can check in only within this radius of the office.</p>
        </div>
        <Badge tone={isSet ? "success" : "warning"}>{isSet ? "Set" : "Not set"}</Badge>
      </div>

      <div className="space-y-5 p-6">
        <div>
          <label htmlFor="office-name" className="mb-1.5 block text-sm font-medium">Office name</label>
          <input id="office-name" className={inputClass} value={name} onChange={e => { setName(e.target.value); setMessage(null); }} placeholder="B Investment HQ, 6th of October" />
        </div>

        <div className="rounded-2xl border border-[#DCE9E6] bg-[#F5F8F7] p-4 dark:border-slate-800 dark:bg-slate-800/60">
          <p className="text-sm font-medium">Where is the office?</p>
          <p className="mt-0.5 text-xs text-slate-500">Stand inside the office and tap the button, or type the coordinates from Google Maps (right-click the office, then click the numbers to copy).</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button onClick={useHere} disabled={busy} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]">
              <MapPin className="h-4 w-4" />{busy ? "Reading location…" : "Use my current location"}
            </Button>
            {name.trim() && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name.trim())}`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-[#0B4F4B] hover:underline dark:text-[#8FD4C6]">Find this address on Google Maps</a>}
          </div>
          <div className="mt-4">
            <label htmlFor="office-link" className="mb-1.5 block text-sm font-medium">Or paste a Google Maps link</label>
            <input id="office-link" className={inputClass} value={link} onChange={e => readLink(e.target.value)} placeholder="https://www.google.com/maps/place/…  or  29.9285, 30.9188" />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="office-lat" className="mb-1.5 block text-sm font-medium">Latitude</label>
              <input id="office-lat" inputMode="decimal" className={inputClass} value={lat} onChange={e => { setLat(e.target.value); setMessage(null); }} placeholder="29.9285" />
            </div>
            <div>
              <label htmlFor="office-lng" className="mb-1.5 block text-sm font-medium">Longitude</label>
              <input id="office-lng" inputMode="decimal" className={inputClass} value={lng} onChange={e => { setLng(e.target.value); setMessage(null); }} placeholder="30.9188" />
            </div>
          </div>
          {accuracy !== null && <p className="mt-2 text-xs text-slate-500">Device accuracy about {Math.round(accuracy)} m. Indoors it can be weaker, so a larger radius may help.</p>}
          {hasPoint && <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-semibold text-[#0B4F4B] hover:underline dark:text-[#8FD4C6]">Check this point on Google Maps</a>}
        </div>

        <div className="max-w-xs">
          <label htmlFor="office-radius" className="mb-1.5 block text-sm font-medium">Allowed radius (metres)</label>
          <input id="office-radius" inputMode="numeric" className={inputClass} value={radius} onChange={e => { setRadius(e.target.value.replace(/[^0-9]/g, "")); setMessage(null); }} placeholder="150" />
          <p className="mt-1 text-xs text-slate-400">150 m works for most buildings.</p>
        </div>

        {message && <p role="status" className={`rounded-xl px-4 py-3 text-sm ${message.tone === "ok" ? "bg-[#E8F3F1] text-[#063C39] dark:bg-[#133E3C] dark:text-[#D7F1EC]" : "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200"}`}>{message.text}</p>}
      </div>

      <div className="border-t border-[#DCE9E6] px-6 py-4 dark:border-slate-800">
        <Button onClick={save} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]"><Check className="h-4 w-4" />Save office location</Button>
        <span className="ml-3 text-xs text-slate-400">Demo only: saved in this browser.</span>
      </div>
    </div>
  );
}

/* ── Zones ── */
function ZonesTab() {
  const [zones, setZones] = useState(defaultZones);
  const [adding, setAdding] = useState(false);
  const [newZone, setNewZone] = useState("");
  const [saved, setSaved] = useState(false);

  const add = () => {
    if (!newZone.trim()) return;
    setZones([...zones, { id: `z-${Date.now()}`, name: newZone.trim(), active: true }]);
    setNewZone("");
    setAdding(false);
    setSaved(false);
  };

  const toggle = (id: string) => setZones(zones.map(z => z.id === id ? { ...z, active: !z.active } : z));
  const remove = (id: string) => setZones(zones.filter(z => z.id !== id));

  return (
    <div className="rounded-3xl border border-[#DCE9E6] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-[#DCE9E6] px-6 py-5 dark:border-slate-800">
        <div>
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">Meeting zones</h2>
          <p className="mt-0.5 text-sm text-slate-500">Zones available in the outside meeting request form.</p>
        </div>
        <div className="flex gap-2">
          {!adding && (
            <Button onClick={() => setAdding(true)} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]">
              <Plus className="h-4 w-4" /> Add zone
            </Button>
          )}
        </div>
      </div>

      {adding && (
        <div className="flex items-center gap-3 border-b border-[#DCE9E6] bg-[#F5F8F7] px-6 py-4 dark:border-slate-800 dark:bg-slate-800">
          <MapPin className="h-4 w-4 shrink-0 text-[#0B4F4B]" />
          <input
            autoFocus
            value={newZone}
            onChange={e => setNewZone(e.target.value)}
            onKeyDown={e => e.key === "Enter" && add()}
            placeholder="e.g. Sheikh Zayed"
            className="flex-1 rounded-xl border border-[#DCE9E6] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900"
          />
          <Button onClick={add} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]"><Check className="h-4 w-4" /></Button>
          <Button variant="outline" onClick={() => { setAdding(false); setNewZone(""); }}><X className="h-4 w-4" /></Button>
        </div>
      )}

      <div className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
        {zones.map(zone => (
          <div key={zone.id} className="flex items-center gap-4 px-6 py-4">
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-[#E8F3F1] dark:bg-[#133E3C]">
              <MapPin className="h-4 w-4 text-[#0B4F4B] dark:text-[#8FD4C6]" />
            </div>
            <span className="flex-1 text-sm font-medium text-slate-900 dark:text-white">{zone.name}</span>
            <Badge tone={zone.active ? "success" : "default"}>{zone.active ? "Active" : "Inactive"}</Badge>
            <button
              onClick={() => toggle(zone.id)}
              className="text-xs font-semibold text-slate-500 hover:text-[#0B4F4B] dark:hover:text-[#8FD4C6]"
            >
              {zone.active ? "Disable" : "Enable"}
            </button>
            <button onClick={() => remove(zone.id)} className="text-slate-300 hover:text-rose-500 dark:text-slate-600">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      <div className="border-t border-[#DCE9E6] px-6 py-4 dark:border-slate-800">
        <Button
          onClick={() => setSaved(true)}
          className="bg-[#0B4F4B] text-white hover:bg-[#063C39]"
        >
          {saved ? <><Check className="h-4 w-4" /> Saved</> : "Save changes"}
        </Button>
        <span className="ml-3 text-xs text-slate-400">Demo only — changes persist in this session.</span>
      </div>
    </div>
  );
}

/* ── Attendance locks ── */
// Static demo check-in/out for non-demo employees (admin view only)
const DEMO_TODAY_ATTENDANCE: Record<string, { checkIn?: string; checkOut?: string }> = {
  "nour-adel":    { checkIn: "9:14 AM" },
  "ahmed-khalil": { checkIn: "8:52 AM", checkOut: "5:30 PM" },
  "omar-nasser":  {},
};

function AttendanceTab({ embedded }: { embedded?: boolean }) {
  const [unlocks, setUnlocks] = useState(defaultUnlocks);
  const [todayRecord, setTodayRecord] = useState<{ checkIn?: { at: string }; checkOut?: { at: string } }>({});

  useEffect(() => {
    const saved = loadUnlocks();
    setUnlocks(list => list.map(u => u.employeeId in saved ? { ...u, unlocked: saved[u.employeeId] } : u));
    // Read real attendance for demo user
    try {
      const d = new Date();
      const key = `opshub-demo-attendance-${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
      const rec = JSON.parse(localStorage.getItem(key) ?? "{}") as { checkIn?: { at: string }; checkOut?: { at: string } };
      setTodayRecord(rec);
    } catch { /* storage unavailable */ }
  }, []);

  const toggle = (id: string) => {
    const now = new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", hour12: true, month: "short", day: "numeric" }).format(new Date());
    const next = unlocks.map(u =>
      u.employeeId === id
        ? { ...u, unlocked: !u.unlocked, updatedAt: now }
        : u
    );
    setUnlocks(next);
    saveUnlocks(Object.fromEntries(next.map(u => [u.employeeId, u.unlocked])));
  };

  function getCheckInOut(empId: string): { checkIn?: string; checkOut?: string } {
    if (empId === "ahmed-khalil") {
      const fmt = (iso: string) => new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
      return {
        checkIn:  todayRecord.checkIn?.at  ? fmt(todayRecord.checkIn.at)  : undefined,
        checkOut: todayRecord.checkOut?.at ? fmt(todayRecord.checkOut.at) : undefined,
      };
    }
    return DEMO_TODAY_ATTENDANCE[empId] ?? {};
  }

  return (
    <div className="rounded-3xl border border-[#DCE9E6] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="border-b border-[#DCE9E6] px-6 py-5 dark:border-slate-800">
        <h2 className="text-base font-semibold text-slate-950 dark:text-white">Attendance location locks</h2>
        <p className="mt-0.5 text-sm text-slate-500">
          GPS enforcement is active by default. Toggle <strong>ON</strong> to allow an employee to check in from any location, bypassing the radius requirement.
        </p>
      </div>

      <div className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
        {unlocks.map(u => {
          const { checkIn, checkOut } = getCheckInOut(u.employeeId);
          return (
            <div key={u.employeeId} className="flex items-center gap-4 px-6 py-4">
              <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${u.unlocked ? "bg-amber-50 dark:bg-amber-950/40" : "bg-[#E8F3F1] dark:bg-[#133E3C]"}`}>
                {u.unlocked
                  ? <Unlock className="h-4 w-4 text-amber-600" />
                  : <Lock className="h-4 w-4 text-[#0B4F4B] dark:text-[#8FD4C6]" />
                }
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{u.employeeName}</p>
                {u.unlocked && (
                  <div className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5">
                    {checkIn && (
                      <span className="text-xs text-slate-500">Check in · <span className="font-medium text-slate-700 dark:text-slate-300">{checkIn}</span></span>
                    )}
                    {checkOut && (
                      <span className="text-xs text-slate-500">Check out · <span className="font-medium text-slate-700 dark:text-slate-300">{checkOut}</span></span>
                    )}
                    {u.updatedAt && (
                      <span className="text-xs text-amber-500 dark:text-amber-400">Bypassed · {u.updatedAt}</span>
                    )}
                    {u.reason && (
                      <span className="text-xs text-amber-600 dark:text-amber-400">{u.reason}</span>
                    )}
                  </div>
                )}
              </div>
              {u.unlocked && <Badge tone="warning">Bypass ON</Badge>}
              <button
                onClick={() => toggle(u.employeeId)}
                aria-label={u.unlocked ? "Lock — enforce GPS radius" : "Unlock — allow any location"}
                className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors duration-200 ${u.unlocked ? "bg-[#0B4F4B]" : "bg-slate-200 dark:bg-slate-700"}`}
              >
                <span className={`block h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${u.unlocked ? "translate-x-5" : ""}`} />
              </button>
            </div>
          );
        })}
      </div>

      <div className="border-t border-[#DCE9E6] bg-[#F5F8F7] px-6 py-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800">
        <Shield className="mb-1 h-4 w-4 text-[#6C807C]" />
        Each change is logged with a timestamp. Employees with bypass ON can check in from any location — this is flagged in their attendance record.
      </div>
    </div>
  );
}

/* ── Work schedule ── */
function toTimeString(h: number, m: number) { return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`; }
function fromTimeString(val: string): { hour: number; minute: number } {
  const [h, m] = val.split(":").map(Number);
  return { hour: isNaN(h) ? 11 : h, minute: isNaN(m) ? 0 : m };
}

const SAT_RULES: { value: SaturdayOffRule; label: string }[] = [
  { value: "2nd_4th", label: "2nd and 4th Saturdays off (default)" },
  { value: "1st_3rd", label: "1st and 3rd Saturdays off" },
  { value: "all",     label: "All Saturdays off" },
  { value: "none",    label: "No Saturdays off (all work)" },
];

function ScheduleTab() {
  const [schedule, setSchedule] = useState<WorkSchedule>(DEFAULT_SCHEDULE);
  const [saved, setSaved] = useState(false);
  const [newRule, setNewRule] = useState<Omit<DeductionRule, "label">>({ minutesLate: 45, deductFraction: 0.75 });

  useEffect(() => { setSchedule(loadWorkSchedule()); }, []);

  function updateDay(dow: number, patch: Partial<DaySchedule>) {
    setSchedule(s => ({ ...s, days: { ...s.days, [dow]: { ...s.days[dow], ...patch } } }));
    setSaved(false);
  }

  function handleStartTime(dow: number, val: string) {
    const { hour, minute } = fromTimeString(val);
    updateDay(dow, { startHour: hour, startMinute: minute });
  }
  function handleEndTime(dow: number, val: string) {
    const { hour, minute } = fromTimeString(val);
    updateDay(dow, { endHour: hour, endMinute: minute });
  }

  function addDeductionRule() {
    if (newRule.minutesLate <= 0 || newRule.deductFraction <= 0) return;
    const h = Math.floor(11 + newRule.minutesLate / 60);
    const m = (11 * 60 + newRule.minutesLate) % 60;
    const ampm = h < 12 ? "AM" : "PM"; const h12 = h % 12 === 0 ? 12 : h % 12;
    const label = `${h12}:${String(m).padStart(2,"0")} ${ampm} — ${newRule.deductFraction >= 1 ? "1 day" : newRule.deductFraction >= 0.5 ? "½ day" : "¼ day"}`;
    setSchedule(s => ({ ...s, deductionRules: [...s.deductionRules, { ...newRule, label }].sort((a,b)=>a.minutesLate-b.minutesLate) }));
    setSaved(false);
  }
  function removeDeductionRule(idx: number) {
    setSchedule(s => ({ ...s, deductionRules: s.deductionRules.filter((_, i) => i !== idx) }));
    setSaved(false);
  }

  function handleSave() {
    saveWorkSchedule(schedule);
    setSaved(true);
  }

  return (
    <div className="space-y-6">
      {/* Per-day hours */}
      <div className="rounded-3xl border border-[#DCE9E6] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-[#DCE9E6] px-6 py-5 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">Office hours per day</h2>
          <p className="mt-0.5 text-sm text-slate-500">Set the shift start and end for each day of the week. The start time is used to calculate delays.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-[#DCE9E6] dark:border-slate-800">
                {["Day", "Start", "End", "Hours", "Day off"].map(h => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
              {[0,1,2,3,4,5,6].map(dow => {
                const day = schedule.days[dow];
                const isSat = dow === 6; const isFri = dow === 5;
                return (
                  <tr key={dow} className={`transition ${day.isOff ? "opacity-50" : "hover:bg-[#F5F8F7] dark:hover:bg-slate-800/50"}`}>
                    <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{DAY_NAMES_FULL[dow]}{isSat ? " *" : ""}</td>
                    <td className="px-5 py-3">
                      <input type="time" value={toTimeString(day.startHour, day.startMinute)}
                        disabled={day.isOff}
                        onChange={e => handleStartTime(dow, e.target.value)}
                        className="rounded-lg border border-[#DCE9E6] bg-transparent px-2 py-1.5 text-sm outline-none focus:border-[#0B4F4B] disabled:opacity-40 dark:border-slate-700" />
                    </td>
                    <td className="px-5 py-3">
                      <input type="time" value={toTimeString(day.endHour, day.endMinute)}
                        disabled={day.isOff}
                        onChange={e => handleEndTime(dow, e.target.value)}
                        className="rounded-lg border border-[#DCE9E6] bg-transparent px-2 py-1.5 text-sm outline-none focus:border-[#0B4F4B] disabled:opacity-40 dark:border-slate-700" />
                    </td>
                    <td className="px-5 py-3 text-slate-500 text-xs">{day.isOff ? "—" : formatDayHours(day)}</td>
                    <td className="px-5 py-3">
                      <button
                        onClick={() => updateDay(dow, { isOff: !day.isOff })}
                        title={isFri ? "Friday is off by default; toggle to make it a workday" : undefined}
                        className={`relative h-6 w-11 rounded-full p-0.5 transition ${day.isOff ? "bg-rose-400" : "bg-[#0B4F4B]"}`}
                      >
                        <span className={`block h-5 w-5 rounded-full bg-white shadow transition-transform ${day.isOff ? "translate-x-5" : ""}`} />
                      </button>
                      {isSat && <span className="ml-2 text-xs text-slate-400">see rule below</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-[#DCE9E6] px-6 py-3 text-xs text-slate-400 dark:border-slate-800">* Saturday follows the Saturday rule below unless the row is toggled off (always off).</p>
      </div>

      {/* Saturday rule */}
      <div className="rounded-3xl border border-[#DCE9E6] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-[#DCE9E6] px-6 py-5 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">Saturday off rule</h2>
          <p className="mt-0.5 text-sm text-slate-500">Which Saturdays are non-working days each month.</p>
        </div>
        <div className="space-y-3 p-6">
          {SAT_RULES.map(r => (
            <label key={r.value} className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 transition ${schedule.saturdayOffRule === r.value ? "border-[#0B4F4B] bg-[#E8F3F1] dark:border-[#8FD4C6] dark:bg-[#133E3C]" : "border-[#DCE9E6] hover:border-[#0B4F4B]/40 dark:border-slate-700"}`}>
              <input type="radio" name="satRule" value={r.value} checked={schedule.saturdayOffRule === r.value}
                onChange={() => { setSchedule(s => ({ ...s, saturdayOffRule: r.value })); setSaved(false); }}
                className="accent-[#0B4F4B]" />
              <span className="text-sm font-medium text-slate-900 dark:text-white">{r.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Deduction rules */}
      <div className="rounded-3xl border border-[#DCE9E6] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-[#DCE9E6] px-6 py-5 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">Late arrival deductions</h2>
          <p className="mt-0.5 text-sm text-slate-500">When an employee checks in after the shift start, these thresholds determine the salary deduction. The highest matching rule applies.</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm">
            <thead>
              <tr className="border-b border-[#DCE9E6] dark:border-slate-800">
                {["Late by (min)", "Approx. check-in time", "Deduction", ""].map(h => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
              {schedule.deductionRules.map((rule, idx) => {
                const totalMin = 11 * 60 + rule.minutesLate;
                const h = Math.floor(totalMin / 60); const m = totalMin % 60;
                const ampm = h < 12 ? "AM" : "PM"; const h12 = h % 12 === 0 ? 12 : h % 12;
                return (
                  <tr key={idx} className="hover:bg-[#F5F8F7] dark:hover:bg-slate-800/50">
                    <td className="px-5 py-3">
                      <input type="number" min={1} max={480} value={rule.minutesLate}
                        onChange={e => {
                          const mins = parseInt(e.target.value, 10);
                          if (!isNaN(mins) && mins > 0) {
                            const updated = [...schedule.deductionRules];
                            updated[idx] = { ...rule, minutesLate: mins };
                            setSchedule(s => ({ ...s, deductionRules: updated.sort((a,b)=>a.minutesLate-b.minutesLate) }));
                            setSaved(false);
                          }
                        }}
                        className="w-20 rounded-lg border border-[#DCE9E6] bg-transparent px-2 py-1.5 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700" />
                    </td>
                    <td className="px-5 py-3 text-slate-500">{h12}:{String(m).padStart(2,"0")} {ampm}</td>
                    <td className="px-5 py-3">
                      <select value={rule.deductFraction}
                        onChange={e => {
                          const frac = parseFloat(e.target.value);
                          const updated = [...schedule.deductionRules];
                          updated[idx] = { ...rule, deductFraction: frac };
                          setSchedule(s => ({ ...s, deductionRules: updated }));
                          setSaved(false);
                        }}
                        className="rounded-lg border border-[#DCE9E6] bg-transparent px-2 py-1.5 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700">
                        <option value={0.25}>¼ day (0.25)</option>
                        <option value={0.50}>½ day (0.50)</option>
                        <option value={0.75}>¾ day (0.75)</option>
                        <option value={1.00}>1 day (1.00)</option>
                      </select>
                    </td>
                    <td className="px-5 py-3">
                      <button onClick={() => removeDeductionRule(idx)} className="text-slate-300 hover:text-rose-500 dark:text-slate-600"><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Add new rule */}
        <div className="flex flex-wrap items-end gap-3 border-t border-[#DCE9E6] p-5 dark:border-slate-800">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Minutes late</label>
            <input type="number" min={1} max={480} value={newRule.minutesLate}
              onChange={e => setNewRule(r => ({ ...r, minutesLate: parseInt(e.target.value,10)||0 }))}
              className="w-24 rounded-lg border border-[#DCE9E6] bg-transparent px-2 py-1.5 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Deduction</label>
            <select value={newRule.deductFraction}
              onChange={e => setNewRule(r => ({ ...r, deductFraction: parseFloat(e.target.value) }))}
              className="rounded-lg border border-[#DCE9E6] bg-transparent px-2 py-1.5 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700">
              <option value={0.25}>¼ day</option>
              <option value={0.50}>½ day</option>
              <option value={0.75}>¾ day</option>
              <option value={1.00}>1 day</option>
            </select>
          </div>
          <Button onClick={addDeductionRule} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]"><Plus className="h-4 w-4" />Add rule</Button>
        </div>

        <div className="rounded-b-3xl border-t border-[#DCE9E6] bg-[#F5F8F7] px-6 py-3 dark:border-slate-800 dark:bg-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5" />
            Delays covered by an employee&apos;s 4-hour monthly excuse balance reduce or eliminate the salary deduction. Unused balance resets on the 1st of each month.
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button onClick={handleSave} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]">
          {saved ? <><Check className="h-4 w-4" />Saved</> : "Save schedule"}
        </Button>
        <span className="text-xs text-slate-400">Demo only — saved in this browser. Changes affect all attendance and finance views immediately.</span>
      </div>
    </div>
  );
}

/* ── Role permissions ── */
function PermissionsTab() {
  const [roles, setRoles] = useState<string[]>([]);
  const [perms, setPerms] = useState<Record<string, Record<string, boolean>>>(DEFAULT_PERMISSIONS);
  const [saved, setSaved] = useState(false);
  const [newRole, setNewRole] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState("");
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  function refresh() { setRoles(loadRoles()); setPerms(loadPermissions()); }
  useEffect(() => { refresh(); }, []);

  const toggle = (role: string, perm: string) => {
    setPerms(p => ({ ...p, [role]: { ...p[role], [perm]: !p[role]?.[perm] } }));
    setSaved(false);
  };

  function addRole() {
    const name = newRole.trim();
    if (!name || roles.includes(name)) return;
    const nextRoles = [...roles, name];
    const nextPerms = { ...perms, [name]: Object.fromEntries(PERMISSION_DEFS.map(p => [p.key, false])) };
    saveRoles(nextRoles); savePermissions(nextPerms);
    setRoles(nextRoles); setPerms(nextPerms); setNewRole(""); setSaved(false);
  }

  function renameRole(old: string) {
    const name = renameVal.trim();
    if (!name || name === old) { setRenaming(null); return; }
    const nextRoles = roles.map(r => r === old ? name : r);
    const nextPerms: Record<string, Record<string, boolean>> = {};
    for (const r of nextRoles) nextPerms[r] = r === name ? (perms[old] ?? {}) : (perms[r] ?? {});
    saveRoles(nextRoles); savePermissions(nextPerms);
    setRoles(nextRoles); setPerms(nextPerms); setRenaming(null); setSaved(false);
  }

  function deleteRole(role: string) {
    const nextRoles = roles.filter(r => r !== role);
    const nextPerms = { ...perms };
    delete nextPerms[role];
    saveRoles(nextRoles); savePermissions(nextPerms);
    setRoles(nextRoles); setPerms(nextPerms); setConfirmDel(null); setSaved(false);
  }

  return (
    <div className="space-y-6 p-6">
      {/* Add new role */}
      <div className="flex items-center gap-3">
        <input value={newRole} onChange={e => setNewRole(e.target.value)}
          onKeyDown={e => e.key === "Enter" && addRole()}
          placeholder="New role name…"
          className="w-56 rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
        <Button onClick={addRole} disabled={!newRole.trim()} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]">
          <Plus className="h-4 w-4 mr-1" /> Add role
        </Button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[700px] text-sm">
          <thead>
            <tr className="border-b border-[#DCE9E6] dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
              <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-widest text-slate-500 w-64">Permission</th>
              {roles.map(role => (
                <th key={role} className="px-3 py-3 text-center text-xs font-semibold uppercase tracking-widest text-slate-500 whitespace-nowrap">
                  <div className="flex flex-col items-center gap-1.5">
                    <span>{role}</span>
                    <div className="flex items-center gap-0.5">
                      <button onClick={() => { setRenaming(role); setRenameVal(role); }}
                        className="rounded p-0.5 text-slate-300 hover:text-[#0B4F4B]" title="Rename">
                        <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
                      </button>
                      {confirmDel === role ? (
                        <>
                          <button onClick={() => deleteRole(role)} className="rounded px-1 py-0.5 text-[10px] bg-rose-500 text-white hover:bg-rose-600">Del</button>
                          <button onClick={() => setConfirmDel(null)} className="rounded px-1 py-0.5 text-[10px] text-slate-400 hover:text-slate-600">×</button>
                        </>
                      ) : (
                        <button onClick={() => setConfirmDel(role)} className="rounded p-0.5 text-slate-300 hover:text-rose-500" title="Delete">
                          <Trash2 className="h-2.5 w-2.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
            {PERMISSION_DEFS.map(perm => (
              <tr key={perm.key} className="transition hover:bg-[#F5F8F7] dark:hover:bg-slate-800/50">
                <td className="px-6 py-3.5"><p className="font-medium text-slate-900 dark:text-white">{perm.label}</p><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{perm.appliesTo}</p></td>
                {roles.map(role => (
                  <td key={role} className="px-3 py-3.5 text-center">
                    <button onClick={() => toggle(role, perm.key)}
                      className={`mx-auto grid h-6 w-6 place-items-center rounded-lg transition ${
                        perms[role]?.[perm.key]
                          ? "bg-[#0B4F4B] text-white hover:bg-[#063C39]"
                          : "border border-[#DCE9E6] text-transparent hover:border-[#0B4F4B] dark:border-slate-700"
                      }`}>
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-3">
        <Button onClick={() => { savePermissions(perms); setSaved(true); }} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]">
          {saved ? <><Check className="h-4 w-4" /> Saved</> : "Save permissions"}
        </Button>
        <span className="text-xs text-slate-400">Changes are saved to this browser and take effect immediately.</span>
      </div>

      {/* Rename modal */}
      {renaming !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setRenaming(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            <h3 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Rename role</h3>
            <input autoFocus value={renameVal} onChange={e => setRenameVal(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") renameRole(renaming); if (e.key === "Escape") setRenaming(null); }}
              className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRenaming(null)}>Cancel</Button>
              <Button onClick={() => renameRole(renaming)} disabled={!renameVal.trim()} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]">Save</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Departments Tab ───────────────────────────────────────────────────────────

function DepartmentsTab() {
  const [depts, setDepts] = useState<Department[]>([]);
  const [empList, setEmpList] = useState<Employee[]>([]);
  const [newName, setNewName] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<Record<string, string>>({});
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setDepts(loadDepartments());
    refresh();
    setEmpList(loadEmployees());
    return onDepartmentsChanged(refresh);
  }, []);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    addDepartment(newName.trim());
    setNewName("");
  }

  function toggleMember(dept: Department, empId: string) {
    const updated = dept.memberIds.includes(empId)
      ? { ...dept, memberIds: dept.memberIds.filter(id => id !== empId) }
      : { ...dept, memberIds: [...dept.memberIds, empId] };
    saveDepartment(updated);
  }

  function renameDept(dept: Department) {
    const name = editingName[dept.id]?.trim();
    if (!name || name === dept.name) { setEditingName(e => ({ ...e, [dept.id]: "" })); return; }
    saveDepartment({ ...dept, name });
    setEditingName(e => ({ ...e, [dept.id]: "" }));
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-base font-semibold text-slate-950 dark:text-white">Departments &amp; Groups</h2>
        <p className="mt-1 text-sm text-slate-500">Create groups and assign employees. These groups are used in announcement targeting.</p>
      </div>

      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          value={newName}
          onChange={e => setNewName(e.target.value)}
          placeholder="New department or group name…"
          className="flex-1 rounded-xl border border-[#DCE9E6] bg-transparent px-3.5 py-2.5 text-sm outline-none transition focus:border-[#0B4F4B] dark:border-slate-700"
        />
        <Button type="submit" disabled={!newName.trim()} className="bg-[#0B4F4B] text-white hover:bg-[#063C39] disabled:opacity-60">
          <Plus className="h-4 w-4" /> Add
        </Button>
      </form>

      <div className="space-y-3">
        {depts.length === 0 && (
          <p className="rounded-2xl border border-dashed border-[#DCE9E6] p-8 text-center text-sm text-slate-400 dark:border-slate-700">No departments yet.</p>
        )}
        {depts.map(dept => (
          <div key={dept.id} className="rounded-2xl border border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3 px-5 py-4">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#E8F3F1] dark:bg-[#133E3C]">
                <Users className="h-4 w-4 text-[#0B4F4B] dark:text-[#8FD4C6]" />
              </span>

              {editingName[dept.id] ? (
                <input
                  autoFocus
                  value={editingName[dept.id]}
                  onChange={e => setEditingName(n => ({ ...n, [dept.id]: e.target.value }))}
                  onBlur={() => renameDept(dept)}
                  onKeyDown={e => { if (e.key === "Enter") renameDept(dept); if (e.key === "Escape") setEditingName(n => ({ ...n, [dept.id]: "" })); }}
                  className="flex-1 rounded-xl border border-[#0B4F4B] bg-transparent px-3 py-1.5 text-sm font-semibold outline-none dark:border-[#8FD4C6]"
                />
              ) : (
                <button
                  onClick={() => setEditingName(n => ({ ...n, [dept.id]: dept.name }))}
                  className="flex-1 text-left text-sm font-semibold text-slate-900 hover:text-[#0B4F4B] dark:text-white dark:hover:text-[#8FD4C6]"
                  title="Click to rename"
                >
                  {dept.name}
                </button>
              )}

              <span className="rounded-full bg-[#E8F3F1] px-2 py-0.5 text-xs font-semibold text-[#0B4F4B] dark:bg-[#133E3C] dark:text-[#8FD4C6]">
                {dept.memberIds.length} member{dept.memberIds.length !== 1 ? "s" : ""}
              </span>

              <button onClick={() => setExpanded(e => e === dept.id ? null : dept.id)}
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:text-[#0B4F4B] dark:hover:text-[#8FD4C6]">
                {expanded === dept.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {confirmDel === dept.id ? (
                <div className="flex gap-1">
                  <Button size="sm" className="bg-rose-600 text-white hover:bg-rose-700" onClick={() => { deleteDepartment(dept.id); setConfirmDel(null); }}>Delete</Button>
                  <Button size="sm" variant="outline" onClick={() => setConfirmDel(null)}>Cancel</Button>
                </div>
              ) : (
                <button onClick={() => setConfirmDel(dept.id)}
                  className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            {expanded === dept.id && (
              <div className="border-t border-[#DCE9E6] px-5 py-4 dark:border-slate-800">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Select members</p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {empList.map(emp => (
                    <label key={emp.id} className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 transition ${dept.memberIds.includes(emp.id) ? "border-[#0B4F4B] bg-[#E8F3F1] dark:border-[#8FD4C6]/50 dark:bg-[#133E3C]" : "border-[#DCE9E6] hover:border-[#0B4F4B]/40 dark:border-slate-700"}`}>
                      <input type="checkbox" checked={dept.memberIds.includes(emp.id)} onChange={() => toggleMember(dept, emp.id)} className="h-4 w-4 accent-[#0B4F4B]" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{emp.name}</p>
                        <p className="truncate text-xs text-slate-400">{emp.role}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── HR Profiles Tab ───────────────────────────────────────────────────────────

const EMPTY_PROFILE = {
  name: "", role: "Broker" as string, department: "Sales" as string,
  title: "", employeeCode: "", phone: "", email: "", address: "", joined: "",
  manager: "", salary: undefined as number | undefined,
};

export function HRProfilesTab() {
  const identity = useIdentity();
  const [emps, setEmps] = useState<Employee[]>([]);
  const [selected, setSelected] = useState<Employee | null>(null);
  const [search, setSearch] = useState("");
  const [addModal, setAddModal] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_PROFILE });
  const [depts, setDepts] = useState<string[]>([]);

  function refresh() {
    const all = loadEmployees();
    setEmps(all);
    return all;
  }

  useEffect(() => {
    const all = refresh();
    if (all.length > 0) setSelected(all[0]);
    import("@/lib/departments-store").then(m => {
      const ds = m.loadDepartments();
      setDepts(ds.length > 0 ? ds.map((d: { name: string }) => d.name) : [...DEPARTMENTS_LIST]);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openAdd() {
    const today = new Date();
    const todayISO = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`;
    import("@/lib/employees-store").then(({ generateEmployeeCode }) => {
      setForm({ ...EMPTY_PROFILE, employeeCode: generateEmployeeCode(), joined: todayISO });
    });
    setAddModal(true);
  }

  function handleCreate() {
    if (!form.name.trim()) return;
    const created = addEmployee({
      name: form.name.trim(), role: form.role, department: form.department,
      status: "Active", email: form.email, location: form.address || "",
      joined: form.joined, title: form.title || undefined,
      employeeCode: form.employeeCode || undefined,
      phone: form.phone || undefined, address: form.address || undefined,
      manager: form.manager || undefined, salary: form.salary,
    });
    logAuditEvent({
      category: "admin", action: "employee_created",
      actorId: identity.employeeId, actorName: identity.employeeName,
      subjectId: created.id, subjectName: created.name,
      description: `Employee profile created: ${created.name}`,
      details: `${created.role}${created.department ? ` · ${created.department}` : ""}${created.employeeCode ? ` · ${created.employeeCode}` : ""}`,
    });
    const all = refresh();
    setSelected(all.find(e => e.id === created.id) ?? null);
    setAddModal(false);
  }

  const inp = (label: string, key: keyof typeof EMPTY_PROFILE, placeholder = "") => (
    <div>
      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</label>
      <input value={(form[key] as string) ?? ""} placeholder={placeholder}
        onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}
        className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
    </div>
  );

  const visible = emps.filter(e => {
    if (!search) return true;
    const q = search.toLowerCase();
    return [e.name, e.role, e.department, e.employeeCode ?? ""].join(" ").toLowerCase().includes(q);
  });

  return (
    <div className="space-y-0">
      <div className="flex h-[calc(100vh-17rem)] min-h-[500px] overflow-hidden rounded-2xl border border-[#DCE9E6] dark:border-slate-800">
        {/* Left: employee list */}
        <div className="flex w-72 shrink-0 flex-col border-r border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900">
          {/* Search + Add */}
          <div className="p-3 border-b border-[#DCE9E6] dark:border-slate-800 space-y-2">
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employees…"
              className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
            <button onClick={openAdd}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#0B4F4B]/40 py-2 text-xs font-semibold text-[#0B4F4B] hover:bg-[#E8F3F1] dark:border-[#8FD4C6]/30 dark:text-[#8FD4C6] dark:hover:bg-[#133E3C] transition">
              <Plus className="h-3.5 w-3.5" /> Add employee
            </button>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-[#DCE9E6] dark:divide-slate-800">
            {visible.map(emp => {
              const isActive = selected?.id === emp.id;
              const initials = emp.name.split(" ").slice(0, 2).map((w: string) => w[0]).join("");
              return (
                <button key={emp.id} onClick={() => setSelected(emp)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-left transition ${isActive ? "bg-[#E8F3F1] dark:bg-[#133E3C]" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"}`}>
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#0B4F4B] text-xs font-bold text-white">
                    {initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-semibold truncate ${isActive ? "text-[#0B4F4B] dark:text-[#8FD4C6]" : "text-slate-800 dark:text-slate-200"}`}>{emp.name}</p>
                    <p className="text-xs text-slate-400 truncate">{emp.role}</p>
                  </div>
                  {emp.employeeCode && (
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{emp.employeeCode}</span>
                  )}
                </button>
              );
            })}
            {visible.length === 0 && (
              <p className="p-6 text-center text-sm text-slate-400">No employees found.</p>
            )}
          </div>
        </div>

        {/* Right: profile detail */}
        <div className="flex-1 overflow-y-auto bg-[#F5F8F7] p-6 dark:bg-slate-950">
          {selected ? (
            <EmployeeProfile
              key={selected.id}
              employeeId={selected.id}
              viewerRole="admin"
              viewerName="HR Admin"
              canSeeSalary
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              Select an employee to view their profile.
            </div>
          )}
        </div>
      </div>

      {/* Add employee profile modal */}
      {addModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-10" onClick={() => setAddModal(false)}>
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">New employee profile</h3>
              <button onClick={() => setAddModal(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {/* Employee Code */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Employee Code</label>
                <div className="flex gap-2">
                  <input value={form.employeeCode} placeholder="EMP-001"
                    onChange={e => setForm(p => ({ ...p, employeeCode: e.target.value }))}
                    className="min-w-0 flex-1 rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
                  <button type="button"
                    onClick={() => import("@/lib/employees-store").then(({ generateEmployeeCode }) => setForm(p => ({ ...p, employeeCode: generateEmployeeCode() })))}
                    className="shrink-0 rounded-xl border border-[#DCE9E6] px-2.5 py-2 text-slate-500 hover:border-[#0B4F4B] hover:text-[#0B4F4B] transition" title="Auto-generate">
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {/* Full Name */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Full Name *</label>
                <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Ahmed Khalil"
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
              {inp("Job Title", "title", "e.g. Senior Broker")}
              {/* Role */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Role</label>
                <select value={form.role} onChange={e => setForm(p => ({ ...p, role: e.target.value }))}
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                  {ROLES_LIST.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              {/* Department */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Department</label>
                <select value={form.department} onChange={e => setForm(p => ({ ...p, department: e.target.value }))}
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                  {(depts.length > 0 ? depts : [...DEPARTMENTS_LIST]).map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              {/* Direct Manager */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Direct Manager</label>
                <select value={form.manager} onChange={e => setForm(p => ({ ...p, manager: e.target.value }))}
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                  <option value="">— None —</option>
                  {emps.map(e => <option key={e.id} value={e.name}>{e.name} ({e.role})</option>)}
                </select>
              </div>
              {inp("Email Address", "email", "name@company.com")}
              {inp("Phone Number", "phone", "+20 1xx xxx xxxx")}
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Address</label>
                <input value={form.address} onChange={e => setForm(p => ({ ...p, address: e.target.value }))}
                  placeholder="Residential or work address"
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Hiring Date</label>
                <DatePicker value={form.joined} onChange={v => setForm(p => ({ ...p, joined: v }))} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Monthly Salary (EGP)</label>
                <input type="number" value={form.salary ?? ""}
                  onChange={e => setForm(p => ({ ...p, salary: e.target.value ? Number(e.target.value) : undefined }))}
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAddModal(false)}>Cancel</Button>
              <Button onClick={handleCreate} disabled={!form.name.trim()}
                className="bg-[#0B4F4B] text-white hover:bg-[#063C39] disabled:opacity-50">
                Create profile
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Users Tab ─────────────────────────────────────────────────────────────────

function formatLastSeen(iso?: string): string {
  if (!iso) return "Never";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function formatCreatedAt(iso?: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function UsersTab() {
  const identity = useIdentity();
  const [emps, setEmps] = useState<Employee[]>([]);
  const [depts, setDepts] = useState<Department[]>([]);
  const [modal, setModal] = useState<null | "add" | Employee>(null);
  const [groupsEmp, setGroupsEmp] = useState<Employee | null>(null);
  const [resetEmp, setResetEmp] = useState<Employee | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  // Simplified account form — only account-level fields
  const [uf, setUf] = useState({ name: "", email: "", password: "", role: "Broker" as string, status: "Active" });
  const [showPw, setShowPw] = useState(false);
  const [saveError, setSaveError] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const pwStrength = uf.password ? scorePassword(uf.password) : null;

  // Name combobox (add mode)
  const [nameSearch, setNameSearch] = useState("");
  const [showNameDrop, setShowNameDrop] = useState(false);
  const [linkedEmpId, setLinkedEmpId] = useState<string | null>(null);

  const ROLE_DEPT: Record<string, string> = {
    "CEO / Owner": "Executive", "Finance": "Finance", "Sales Manager": "Sales",
    "Broker": "Sales", "Operations Admin": "Operations", "Marketeer": "Marketing",
  };

  function refresh() { setEmps(loadEmployees()); setDepts(loadDepartments()); }
  useEffect(() => {
    refresh();
    return onDepartmentsChanged(() => setDepts(loadDepartments()));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Honor ?linkEmployee=<id> — open the Add modal with that employee pre-selected so the full-access user
  // can set a username/password in one click after onboarding.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const id = new URLSearchParams(window.location.search).get("linkEmployee");
    if (!id) return;
    const emp = loadEmployees().find(e => e.id === id);
    if (!emp || hasLoginCredential(emp)) return; // Already has a login — no reason to force-open the add modal.
    setUf({ name: emp.name, email: emp.email || "", password: "", role: emp.role || "Broker", status: emp.status || "Active" });
    setNameSearch(emp.name);
    setLinkedEmpId(emp.id);
    setShowNameDrop(false);
    setShowPw(false);
    setModal("add");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openAdd() {
    setUf({ name: "", email: "", password: "", role: "Broker", status: "Active" });
    setNameSearch(""); setLinkedEmpId(null); setShowNameDrop(false); setShowPw(false);
    setSaveError("");
    setModal("add");
  }
  function openEdit(emp: Employee) {
    setUf({ name: emp.name, email: emp.email || "", password: "", role: emp.role, status: emp.status });
    setShowPw(false);
    setSaveError("");
    setModal(emp);
  }

  async function handleSave() {
    if (!uf.name.trim() && !linkedEmpId) return;
    setSaveError("");

    // Complexity gate — only when an admin is actively setting a password.
    if (uf.password) {
      const s = scorePassword(uf.password);
      if (!s.meetsMinimum) {
        setSaveError("Password doesn't meet the minimum requirements.");
        return;
      }
    }

    setSaving(true);
    try {
      let targetEmpId: string | null = null;
      let credentialsWereSet = false;

      if (modal === "add") {
        if (linkedEmpId) {
          const existing = emps.find(e => e.id === linkedEmpId);
          const changes: Partial<Employee> = { email: uf.email, role: uf.role, status: uf.status };
          if (!existing?.department) changes.department = ROLE_DEPT[uf.role] || "Sales";
          updateEmployee(linkedEmpId, changes);
          if (uf.password) {
            await setEmployeePassword(linkedEmpId, uf.password);
            updateEmployee(linkedEmpId, { mustChangePassword: true });
            credentialsWereSet = true;
          }
          targetEmpId = linkedEmpId;
        } else {
          const created = addEmployee({
            name: uf.name.trim(), email: uf.email,
            role: uf.role, status: uf.status, department: ROLE_DEPT[uf.role] || "Sales",
            location: "", joined: "",
          });
          if (uf.password) {
            await setEmployeePassword(created.id, uf.password);
            updateEmployee(created.id, { mustChangePassword: true });
            credentialsWereSet = true;
          }
          targetEmpId = created.id;
        }
      } else {
        const emp = modal as Employee;
        const changes: Partial<Employee> = { email: uf.email, role: uf.role, status: uf.status };
        if (!emp.department) changes.department = ROLE_DEPT[uf.role] || "Sales";
        updateEmployee(emp.id, changes);
        if (uf.password) {
          await setEmployeePassword(emp.id, uf.password);
          updateEmployee(emp.id, { mustChangePassword: true });
          credentialsWereSet = true;
        }
        targetEmpId = emp.id;
      }

      // Audit: record admin-initiated credential events against the target employee.
      if (targetEmpId) {
        const target = loadEmployees().find(e => e.id === targetEmpId);
        if (credentialsWereSet) {
          logAuthEvent({
            employeeId: targetEmpId, employeeName: target?.name,
            actorId: identity.employeeId, actorName: identity.employeeName,
            action: "password_set_by_admin",
          });
        }
        // Mint welcome link in both cases: admin set a password (candidate still gets forced change)
        // OR admin left it blank (candidate sets their own on the welcome page).
        generateWelcomeToken(targetEmpId);
        logAuthEvent({
          employeeId: targetEmpId, employeeName: target?.name,
          actorId: identity.employeeId, actorName: identity.employeeName,
          action: "welcome_token_issued",
          details: credentialsWereSet ? "admin-set password (forced change on first login)" : "candidate will set own password",
        });
      }

      refresh();
      setModal(null);
    } catch {
      setSaveError("Something went wrong saving the user. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function handleDelete(id: string) {
    const target = emps.find(e => e.id === id);
    deleteEmployee(id);
    if (target) {
      logAuditEvent({
        category: "admin", action: "employee_deleted",
        actorId: identity.employeeId, actorName: identity.employeeName,
        subjectId: target.id, subjectName: target.name,
        description: `Employee profile deleted: ${target.name}`,
        details: `${target.role}${target.department ? ` · ${target.department}` : ""}`,
      });
    }
    refresh(); setConfirmDel(null);
  }

  const visible = emps.filter(e => {
    if (!search) return true;
    const q = search.toLowerCase();
    return [e.name, e.role, e.department, e.status, e.email].join(" ").toLowerCase().includes(q);
  });

  const rolePill: Record<string, string> = {
    "CEO / Owner":      "bg-amber-100 text-amber-700",
    "Sales Manager":    "bg-violet-100 text-violet-700",
    "Finance":          "bg-blue-100 text-blue-700",
    "Broker":           "bg-sky-100 text-sky-700",
    "Operations Admin": "bg-teal-50 text-teal-700",
    "Marketeer":        "bg-pink-100 text-pink-700",
  };

  type StatusCfg = { dot: string; labelClass: string; sessionLabel: string | null; sessionClass: string };
  const statusConfig: Record<string, StatusCfg> = {
    "Active":   { dot: "bg-emerald-500", labelClass: "text-emerald-600", sessionLabel: "Active session", sessionClass: "text-emerald-600" },
    "Inactive": { dot: "bg-slate-300",   labelClass: "text-slate-400",   sessionLabel: null,             sessionClass: "" },
  };
  const INACTIVE_CFG: StatusCfg = { dot: "bg-slate-300", labelClass: "text-slate-400", sessionLabel: null, sessionClass: "" };

  // Name dropdown: only employees without a user account
  const nameOptions = emps
    .filter(e => !hasLoginCredential(e))
    .filter(e => !nameSearch || e.name.toLowerCase().includes(nameSearch.toLowerCase()))
    .slice(0, 8);
  const exactMatch = emps.find(e => !hasLoginCredential(e) && e.name.toLowerCase() === nameSearch.toLowerCase());

  // Password field (reused in both add/edit). Optional — leaving blank mints a welcome link
  // that lets the candidate set their own password on the welcome page.
  const pwField = (
    <div>
      <label className="mb-1 block text-xs font-semibold text-slate-500">Initial password (optional)</label>
      <div className="relative">
        <input value={uf.password} onChange={e => setUf(p => ({ ...p, password: e.target.value }))}
          type={showPw ? "text" : "password"}
          placeholder="Leave blank — candidate sets their own on the welcome page"
          className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 pr-9 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
        <button type="button" onClick={() => setShowPw(v => !v)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
          {showPw
            ? <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
            : <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          }
        </button>
      </div>
      {pwStrength && (
        <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Strength</p>
            <p className="text-[10px] font-semibold text-slate-700 dark:text-slate-200">{pwStrength.label}</p>
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className={`h-full transition-all ${
                pwStrength.score <= 1 ? "bg-rose-500" :
                pwStrength.score === 2 ? "bg-amber-500" :
                pwStrength.score === 3 ? "bg-lime-500" : "bg-emerald-500"
              }`}
              style={{ width: `${(pwStrength.score / 4) * 100}%` }}
            />
          </div>
          {pwStrength.issues.length > 0 ? (
            <ul className="mt-1.5 space-y-0.5 text-[10px] text-slate-500 dark:text-slate-400">
              {pwStrength.issues.map(k => <li key={k}>• {describeIssue(k)}</li>)}
            </ul>
          ) : (
            <p className="mt-1.5 text-[10px] text-emerald-700 dark:text-emerald-400">Meets requirements (min {MIN_LENGTH} chars, upper + lower + digit).</p>
          )}
        </div>
      )}
      <p className="mt-1 text-[11px] text-slate-400">The password is stored as a one-way hash. HR never sees it.</p>
    </div>
  );

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">Users</h2>
          <p className="mt-1 text-sm text-slate-500">{emps.length} user{emps.length !== 1 ? "s" : ""} in this workspace.</p>
        </div>
        <Button onClick={openAdd} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]">
          <Plus className="h-4 w-4 mr-1.5" /> Add user
        </Button>
      </div>

      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search users…"
        className="w-full max-w-sm rounded-xl border border-[#DCE9E6] px-3.5 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />

      <div className="overflow-hidden rounded-2xl border border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#DCE9E6] dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
              {["User", "Role", "Department", "Status", "Session", "Created", ""].map(h => (
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-400 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((emp, i) => {
              const sCfg = statusConfig[emp.status] ?? INACTIVE_CFG;
              return (
                <tr key={emp.id} className={`group border-b border-slate-50 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 ${i === visible.length - 1 ? "border-0" : ""}`}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="relative shrink-0">
                        <div className="grid h-9 w-9 place-items-center rounded-full bg-[#0B4F4B] text-xs font-bold text-white">
                          {emp.name.split(" ").slice(0, 2).map(w => w[0]).join("")}
                        </div>
                        <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-slate-900 ${sCfg.dot}`} />
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-slate-100">{emp.name}</p>
                        <p className="text-xs text-slate-400">{emp.email || <span className="italic">no email set</span>}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${rolePill[emp.role] ?? "bg-slate-100 text-slate-600"}`}>{emp.role}</span>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">{emp.department || "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`flex items-center gap-1.5 text-sm font-medium ${sCfg.labelClass}`}>
                      <span className={`h-2 w-2 rounded-full ${sCfg.dot}`} />{emp.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {sCfg.sessionLabel
                      ? <span className={`flex items-center gap-1.5 text-sm font-medium ${sCfg.sessionClass}`}><span className={`h-2 w-2 rounded-full ${sCfg.dot}`} />{sCfg.sessionLabel}</span>
                      : <span className="text-sm text-slate-400">Last seen {formatLastSeen(emp.lastSeen)}</span>}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-400 whitespace-nowrap">{formatCreatedAt(emp.createdAt)}</td>
                  <td className="px-4 py-3">
                    {confirmDel === emp.id ? (
                      <div className="flex items-center gap-1">
                        <button onClick={() => handleDelete(emp.id)} className="rounded px-2 py-0.5 text-xs bg-rose-500 text-white hover:bg-rose-600">Delete</button>
                        <button onClick={() => setConfirmDel(null)} className="rounded px-2 py-0.5 text-xs text-slate-400 hover:text-slate-600">Cancel</button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-0.5">
                        <button onClick={() => openEdit(emp)}
                          className="rounded p-1.5 text-blue-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition" title="Edit">
                          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
                        </button>
                        <button onClick={() => setGroupsEmp(emp)}
                          className="rounded p-1.5 text-slate-400 hover:text-[#0B4F4B] hover:bg-slate-100 dark:hover:bg-slate-800 transition" title="Manage Groups">
                          <Users className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => setResetEmp(emp)}
                          className="rounded p-1.5 text-slate-400 hover:text-[#0B4F4B] hover:bg-[#E8F3F1] dark:hover:bg-slate-800 transition" title="Generate reset link" aria-label={`Generate password reset link for ${emp.name}`}>
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => { updateEmployee(emp.id, { status: emp.status === "Inactive" ? "Active" : "Inactive" }); refresh(); }}
                          className={`rounded p-1.5 transition ${emp.status === "Inactive" ? "text-emerald-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40" : "text-amber-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"}`}
                          title={emp.status === "Inactive" ? "Activate" : "Deactivate"}>
                          {emp.status === "Inactive" ? <UserCheck className="h-3.5 w-3.5" /> : <UserX className="h-3.5 w-3.5" />}
                        </button>
                        <button onClick={() => setConfirmDel(emp.id)}
                          className="rounded p-1.5 text-rose-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition" title="Delete">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center">
                  <Users className="mx-auto mb-2 h-8 w-8 text-slate-200 dark:text-slate-700" />
                  <p className="text-sm text-slate-400">{search ? "No users match your search." : "No users yet."}</p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {resetEmp && <ResetLinkDialog employee={resetEmp} onClose={() => setResetEmp(null)} />}

      {/* Add / Edit user modal */}
      {modal !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setModal(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{modal === "add" ? "Add user" : "Edit user"}</h3>
              <button onClick={() => setModal(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
            </div>

            <div className="space-y-4">
              {/* Employee Name — combobox in add mode, read-only chip in edit */}
              {modal === "add" ? (
                <div className="relative">
                  <label className="mb-1 block text-xs font-semibold text-slate-500">Employee Name *</label>
                  <input value={nameSearch}
                    onChange={e => { setNameSearch(e.target.value); setUf(p => ({ ...p, name: e.target.value })); setLinkedEmpId(null); setShowNameDrop(true); }}
                    onFocus={() => setShowNameDrop(true)}
                    onBlur={() => setTimeout(() => setShowNameDrop(false), 150)}
                    placeholder="Search profiles or type a new name…"
                    className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
                  {linkedEmpId && (
                    <p className="mt-1 text-xs text-[#0B4F4B] dark:text-[#8FD4C6]">✓ Linked to existing employee profile · role and email pre-filled</p>
                  )}
                  {showNameDrop && (
                    <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-[#DCE9E6] bg-white shadow-xl dark:border-slate-700 dark:bg-slate-800">
                      <div className="max-h-52 overflow-y-auto">
                        {nameOptions.length === 0 && !nameSearch.trim() && (
                          <p className="px-4 py-3 text-xs text-slate-400">No profiles without a user account found.</p>
                        )}
                        {nameOptions.map(e => (
                          <button key={e.id} type="button"
                            onMouseDown={() => {
                              setNameSearch(e.name); setLinkedEmpId(e.id);
                              setUf(p => ({ ...p, name: e.name, email: e.email || p.email, role: e.role }));
                              setShowNameDrop(false);
                            }}
                            className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-700">
                            <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#0B4F4B] text-xs font-bold text-white">
                              {e.name.split(" ").slice(0, 2).map(w => w[0]).join("")}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{e.name}</p>
                              <p className="text-xs text-slate-400 truncate">{e.role} · {e.department}</p>
                            </div>
                            {e.employeeCode && <span className="text-[10px] font-mono text-slate-400">{e.employeeCode}</span>}
                          </button>
                        ))}
                      </div>
                      {!exactMatch && nameSearch.trim() && (
                        <div className="border-t border-[#DCE9E6] dark:border-slate-700 px-4 py-2.5 text-xs text-slate-400">
                          <span className="font-semibold text-slate-600 dark:text-slate-200">&ldquo;{nameSearch}&rdquo;</span> will be created as a new employee
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">Employee</label>
                  <div className="flex items-center gap-3 rounded-xl border border-[#DCE9E6] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5">
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#0B4F4B] text-xs font-bold text-white">
                      {(modal as Employee).name.split(" ").slice(0, 2).map(w => w[0]).join("")}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{(modal as Employee).name}</p>
                      <p className="text-xs text-slate-400">{(modal as Employee).employeeCode || (modal as Employee).id}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Email / Username */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">Email / Username *</label>
                <input value={uf.email} onChange={e => setUf(p => ({ ...p, email: e.target.value }))}
                  type="email" placeholder="name@company.com"
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>

              {/* Password */}
              {pwField}

              {/* Role + Status — 2 col */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">Role *</label>
                  <select value={uf.role} onChange={e => setUf(p => ({ ...p, role: e.target.value }))}
                    className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                    {ROLES_LIST.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">Status *</label>
                  <select value={uf.status} onChange={e => setUf(p => ({ ...p, status: e.target.value }))}
                    className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                    {STATUS_LIST.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>

              {/* Groups */}
              {depts.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold text-slate-500 uppercase tracking-wide">Groups</p>
                  <div className="grid grid-cols-2 gap-2">
                    {depts.map(dept => {
                      const empForGroup = modal !== "add" ? (modal as Employee) : (linkedEmpId ? emps.find(e => e.id === linkedEmpId) : null);
                      const empId = empForGroup?.id ?? null;
                      const isAuto = empForGroup ? dept.name.toLowerCase() === empForGroup.department.toLowerCase() : false;
                      const isMember = empId ? dept.memberIds.includes(empId) : false;
                      return (
                        <label key={dept.id} className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 transition ${isMember ? "border-[#0B4F4B] bg-[#E8F3F1] dark:border-[#8FD4C6]/50 dark:bg-[#133E3C]" : "border-[#DCE9E6] hover:border-[#0B4F4B]/40 dark:border-slate-700"} ${!empId ? "opacity-40 cursor-not-allowed" : ""}`}>
                          <input type="checkbox" checked={isMember} disabled={isAuto || !empId}
                            onChange={() => {
                              if (!empId) return;
                              const updated = isMember
                                ? { ...dept, memberIds: dept.memberIds.filter(id => id !== empId) }
                                : { ...dept, memberIds: [...dept.memberIds, empId] };
                              saveDepartment(updated); refresh();
                            }}
                            className="h-3.5 w-3.5 accent-[#0B4F4B]" />
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{dept.name}</span>
                          {isAuto && <span className="ml-auto text-[10px] text-[#0B4F4B] dark:text-[#8FD4C6]">auto</span>}
                        </label>
                      );
                    })}
                  </div>
                  {modal === "add" && !linkedEmpId && (
                    <p className="mt-1.5 text-xs text-slate-400">Groups can be assigned after the user is created.</p>
                  )}
                </div>
              )}
            </div>

            {saveError && (
              <p className="mt-3 rounded-lg bg-rose-50 border border-rose-100 px-3 py-2 text-xs font-medium text-rose-600 dark:bg-rose-950/40 dark:border-rose-900">{saveError}</p>
            )}

            <div className="mt-6 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setModal(null)} disabled={saving}>Cancel</Button>
              <Button onClick={handleSave}
                disabled={saving || (modal === "add" ? !nameSearch.trim() : false)}
                className="bg-[#0B4F4B] text-white hover:bg-[#063C39] disabled:opacity-50">
                {saving ? "Saving…" : modal === "add" ? "Add user" : "Save changes"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Manage Groups modal */}
      {groupsEmp !== null && (() => {
        const emp = groupsEmp;
        const autoGroup = depts.find(d => d.name.toLowerCase() === emp.department.toLowerCase());
        const autoId = autoGroup?.id ?? null;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setGroupsEmp(null)}>
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Manage Groups</h3>
                  <p className="text-xs text-slate-400 mt-0.5">{emp.name}</p>
                </div>
                <button onClick={() => setGroupsEmp(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
              </div>
              <div className="space-y-2">
                {depts.length === 0 && <p className="text-sm text-slate-400">No groups yet. Create them in the Departments tab first.</p>}
                {depts.map(dept => {
                  const isAuto = dept.id === autoId;
                  const isMember = dept.memberIds.includes(emp.id);
                  return (
                    <label key={dept.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${isMember ? "border-[#0B4F4B] bg-[#E8F3F1] dark:border-[#8FD4C6]/50 dark:bg-[#133E3C]" : "border-[#DCE9E6] hover:border-[#0B4F4B]/40 dark:border-slate-700"}`}>
                      <input type="checkbox" checked={isMember} disabled={isAuto}
                        onChange={() => {
                          const updated = isMember
                            ? { ...dept, memberIds: dept.memberIds.filter(id => id !== emp.id) }
                            : { ...dept, memberIds: [...dept.memberIds, emp.id] };
                          saveDepartment(updated); refresh();
                        }}
                        className="h-4 w-4 accent-[#0B4F4B]" />
                      <div className="flex-1">
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{dept.name}</p>
                        {isAuto && <p className="text-xs text-[#0B4F4B] dark:text-[#8FD4C6]">Auto-assigned (department match)</p>}
                      </div>
                    </label>
                  );
                })}
              </div>
              <div className="mt-5 flex justify-end">
                <Button onClick={() => setGroupsEmp(null)} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]">Done</Button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// ── Audit Trail Tab ───────────────────────────────────────────────────────────

function AuditTrailTab() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [category, setCategory] = useState<AuditCategory | "all">("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [limit, setLimit] = useState(100);

  function reload() {
    setEntries(loadAuditLog({
      category: category === "all" ? undefined : category,
      search: search.trim() || undefined,
      from: dateFrom || undefined,
      to: dateTo || undefined,
    }));
    setLimit(100);
  }

  useEffect(() => { reload(); }, [category, search, dateFrom, dateTo]); // eslint-disable-line react-hooks/exhaustive-deps

  const now = Date.now();
  const todayCount = entries.filter(e => now - new Date(e.at).getTime() < 86_400_000).length;
  const failedLogins = entries.filter(e => e.action === "login_failed" && now - new Date(e.at).getTime() < 7 * 86_400_000).length;
  const hrActions = entries.filter(e => ["leave_approved","leave_declined","excuse_approved","excuse_declined","outside_meeting_approved","outside_meeting_declined"].includes(e.action)).length;

  const catMeta: Record<AuditCategory, { label: string; cls: string }> = {
    auth:        { label: "Security",    cls: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200" },
    hr:          { label: "HR",          cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300" },
    recruitment: { label: "Recruitment", cls: "bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300" },
    admin:       { label: "Admin",       cls: "bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300" },
    crm:         { label: "CRM",         cls: "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300" },
    leads:       { label: "Leads",       cls: "bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300" },
    documents:   { label: "Docs",        cls: "bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300" },
  };

  function descTone(e: AuditEntry): string {
    if (e.action === "login_failed" || e.action.includes("declined") || e.action.includes("rejected") || e.action === "employee_deleted") return "text-rose-600 dark:text-rose-400";
    if (e.action === "login_success" || e.action.includes("approved") || e.action.includes("accepted") || e.action === "employee_created" || e.action === "employee_onboarded") return "text-emerald-600 dark:text-emerald-400";
    return "text-slate-800 dark:text-slate-100";
  }

  function exportCSV() {
    const hdr = ["Timestamp","Category","Event","Actor","Subject","Details"];
    const rows = entries.map(e => [
      new Date(e.at).toLocaleString(), e.category, e.description,
      e.actorName ?? "", e.subjectName ?? "", e.details ?? "",
    ]);
    const csv = [hdr, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g,'""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `audit-log-${todayISO()}.csv`;
    a.click(); URL.revokeObjectURL(url);
  }

  const shown = entries.slice(0, limit);

  return (
    <div className="space-y-5">
      {/* Stats tiles */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Total events", value: entries.length, icon: Activity, cls: "text-[#0B4F4B] dark:text-[#8FD4C6]" },
          { label: "Events today", value: todayCount, icon: Clock, cls: "text-blue-600 dark:text-blue-400" },
          { label: "Failed logins (7d)", value: failedLogins, icon: Shield, cls: "text-rose-600 dark:text-rose-400" },
          { label: "HR decisions", value: hrActions, icon: Users, cls: "text-emerald-600 dark:text-emerald-400" },
        ].map(({ label, value, icon: Icon, cls }) => (
          <div key={label} className="rounded-2xl border border-[#DCE9E6] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-1 flex items-center gap-2">
              <Icon className={`h-4 w-4 ${cls}`} />
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
            </div>
            <p className={`text-2xl font-bold ${cls}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[#DCE9E6] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          <Filter className="h-4 w-4 shrink-0 text-slate-400" />

          <select value={category} onChange={e => setCategory(e.target.value as AuditCategory | "all")}
            className="rounded-xl border border-[#DCE9E6] bg-transparent px-3 py-1.5 text-sm text-slate-700 outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <option value="all">All categories</option>
            {(Object.keys(catMeta) as AuditCategory[]).map(c => (
              <option key={c} value={c}>{catMeta[c].label}</option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Actor or subject…"
              className="w-48 rounded-xl border border-[#DCE9E6] bg-transparent py-1.5 pl-7 pr-3 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </div>

          <div className="flex items-center gap-1.5">
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
              className="rounded-xl border border-[#DCE9E6] bg-transparent px-2.5 py-1.5 text-sm text-slate-700 outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200" />
            <span className="text-xs text-slate-400">to</span>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
              className="rounded-xl border border-[#DCE9E6] bg-transparent px-2.5 py-1.5 text-sm text-slate-700 outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200" />
          </div>

          {(category !== "all" || search || dateFrom || dateTo) && (
            <button onClick={() => { setCategory("all"); setSearch(""); setDateFrom(""); setDateTo(""); }}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-500 hover:border-slate-300 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 transition">
              Clear
            </button>
          )}

          <div className="ml-auto flex items-center gap-2">
            <span className="text-xs text-slate-400">{entries.length} event{entries.length !== 1 ? "s" : ""}</span>
            <button onClick={exportCSV}
              className="flex items-center gap-1.5 rounded-xl border border-[#DCE9E6] px-3 py-1.5 text-xs font-semibold text-[#0B4F4B] hover:bg-[#E8F3F1] dark:border-slate-700 dark:text-[#8FD4C6] dark:hover:bg-[#133E3C] transition">
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-[#DCE9E6] dark:border-slate-800">
        {entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
            <Activity className="h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="text-sm text-slate-400">No events recorded yet.</p>
            <p className="text-xs text-slate-300 dark:text-slate-600">Events appear as users sign in, HR makes decisions, and admin actions are taken.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-[#DCE9E6] bg-[#F4FAF9] dark:border-slate-800 dark:bg-slate-900">
                  <tr>
                    {["Timestamp", "Category", "Event", "Actor", "Subject / Details"].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE9E6] bg-white dark:divide-slate-800 dark:bg-slate-950">
                  {shown.map(e => (
                    <tr key={e.id} className="hover:bg-[#F4FAF9] dark:hover:bg-slate-900 transition">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400">
                        {new Date(e.at).toLocaleString("en", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${catMeta[e.category as AuditCategory]?.cls ?? "bg-slate-100 text-slate-600"}`}>
                          {catMeta[e.category as AuditCategory]?.label ?? e.category}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className={`font-medium ${descTone(e)}`}>{e.description}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{e.actorName ?? "—"}</td>
                      <td className="px-4 py-3">
                        {e.subjectName && <p className="text-xs font-medium text-slate-700 dark:text-slate-200">{e.subjectName}</p>}
                        {e.details && <p className="mt-0.5 text-[11px] text-slate-400">{e.details}</p>}
                        {!e.subjectName && !e.details && <span className="text-slate-300 dark:text-slate-600">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {entries.length > limit && (
              <div className="border-t border-[#DCE9E6] bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-950">
                <button onClick={() => setLimit(l => l + 100)}
                  className="text-xs font-semibold text-[#0B4F4B] hover:underline dark:text-[#8FD4C6]">
                  Load more ({entries.length - limit} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
