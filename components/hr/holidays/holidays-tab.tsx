"use client";

import { useEffect, useState } from "react";
import { loadWorkSchedule, addHoliday, removeHoliday, resetHolidays, loadHolidayNotices, sendHolidayNotice, deleteHolidayNotice, canShiftToThursday, nextThursdayFrom, shiftHolidayToDate, type WorkSchedule, type PublicHoliday, type HolidayNotice } from "@/lib/work-schedule";
import { postAnnouncement, deleteAnnouncement, loadAnnouncements } from "@/lib/announcements-store";
import { KIND_COLOR, KIND_LABEL } from "./holiday-kinds";
import { RevokeNoticeModal, SendNoticeModal, ShiftHolidayModal } from "./holidays-dialogs";
import { useIdentity } from "@/components/identity-context";
import { Bell, ChevronDown, Plus, RefreshCw, Trash2 } from "lucide-react";
import { InlineConfirm } from "@/components/ui/inline-confirm";
import { fmtDateGB } from "@/lib/format";

/* ── Holidays ── */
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
  const [confirmReset, setConfirmReset] = useState(false);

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
    resetHolidays(); setConfirmReset(false); refresh();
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
        <button onClick={() => setConfirmReset(true)} className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
          <RefreshCw className="h-3.5 w-3.5" /> Reset to defaults
        </button>
      </div>
      {confirmReset && (
        <InlineConfirm
          message="Reset to default Egyptian holidays? Any custom holidays will be lost."
          confirmLabel="Reset"
          onConfirm={handleReset}
          onCancel={() => setConfirmReset(false)}
        />
      )}

      {/* Info panel — collapsible */}
      <div className="rounded-2xl border border-brand-100 dark:border-slate-700 bg-brand-25 dark:bg-slate-800/60 overflow-hidden">
        <button
          onClick={() => setShowInfo(v => !v)}
          className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-brand-100/40 dark:hover:bg-slate-700/40 transition"
        >
          <span className="flex items-center gap-1.5"><Bell className="h-3.5 w-3.5 text-brand-700 dark:text-brand-300" /> How notifications &amp; reschedule work</span>
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showInfo ? "rotate-180" : ""}`} />
        </button>
        {showInfo && (
          <div className="border-t border-brand-100 dark:border-slate-700 px-4 pb-4 pt-3 space-y-3 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-start gap-2.5">
              <Bell className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-700 dark:text-brand-300" />
              <div>
                <p className="font-semibold text-slate-800 dark:text-slate-100">Automatic notifications</p>
                <p className="mt-0.5 leading-relaxed text-slate-500 dark:text-slate-400">
                  Within <strong className="text-slate-700 dark:text-slate-200">3 days</strong> of a holiday, full-access users see a confirmation alert in their bell. Once confirmed, all employees receive a notification via the bell and the Home page announcements panel — visible until the holiday passes.
                </p>
              </div>
            </div>
            <div className="border-t border-brand-100 dark:border-slate-700" />
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 text-sm font-bold text-amber-500">⇄</span>
              <div>
                <p className="font-semibold text-slate-800 dark:text-slate-100">Reschedule</p>
                <p className="mt-0.5 leading-relaxed text-slate-500 dark:text-slate-400">
                  Moves the holiday to any date you choose. Per <strong className="text-slate-700 dark:text-slate-200">Egyptian Labor Law</strong>, non-Islamic holidays falling on a weekday (Sun–Wed) may be observed on the nearest <strong className="text-slate-700 dark:text-slate-200">Thursday</strong> — the date picker pre-fills Thursday for eligible holidays. Any previously sent notification is <strong className="text-slate-700 dark:text-slate-200">removed</strong> automatically.
                </p>
              </div>
            </div>
            <div className="border-t border-brand-100 dark:border-slate-700" />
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
      <div className="rounded-2xl border border-brand-100 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">

        {/* Year selector bar */}
        <div className="flex items-center gap-1 border-b border-brand-100 dark:border-slate-700 px-4 py-3 bg-slate-50 dark:bg-slate-800/50">
          {years.map(yr => (
            <button key={yr} onClick={() => setSelectedYear(yr)}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${activeYear === yr ? "bg-brand-700 text-white" : "text-slate-500 hover:text-brand-700 dark:text-slate-400"}`}>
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
              <tr className="border-b border-brand-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                <th className="px-5 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-400 w-28">Date</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">Day</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">Holiday</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">Type</th>
                <th className="px-5 py-2.5 text-right text-xs font-semibold uppercase tracking-wide text-slate-400">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-100 dark:divide-slate-800">
              {visibleHolidays.map(h => {
                const notice = notices.find(n => n.holidayDate === h.date);
                return (
                  <tr key={h.date} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                    <td className="px-5 py-3 text-xs tabular-nums text-slate-500">{fmtDateGB(h.date)}</td>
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
                              className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400 hover:border-brand-700 hover:text-brand-700 dark:hover:text-teal-400 transition">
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
        <div className="border-t border-brand-100 dark:border-slate-700 px-5 py-4 bg-slate-50/60 dark:bg-slate-800/30">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-3">Add holiday</p>
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-slate-500">Date</label>
              <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm outline-none focus:border-brand-700 transition" />
            </div>
            <div className="flex flex-col gap-1 flex-1 min-w-[180px]">
              <label className="text-xs text-slate-500">Name</label>
              <input type="text" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Eid al-Fitr"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm outline-none focus:border-brand-700 transition" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-slate-500">Type</label>
              <select value={form.kind} onChange={e => setForm(f => ({ ...f, kind: e.target.value as PublicHoliday["kind"] }))}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm outline-none focus:border-brand-700 transition">
                <option value="civil">Civil</option>
                <option value="islamic">Islamic</option>
                <option value="coptic">Coptic</option>
              </select>
            </div>
            <button onClick={handleAdd} className="flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 transition">
              <Plus className="h-4 w-4" /> Add
            </button>
          </div>
          {err && <p className="mt-2 text-xs text-rose-600">{err}</p>}
        </div>
      </div>

      {confirmRevoke && (
        <RevokeNoticeModal
          holidayName={schedule?.holidays.find(h => h.date === confirmRevoke)?.name ?? confirmRevoke}
          onCancel={() => setConfirmRevoke(null)}
          onConfirm={doRevoke}
        />
      )}

      {shiftTarget && (
        <ShiftHolidayModal
          target={shiftTarget}
          onDateChange={newDate => setShiftTarget(p => p ? { ...p, newDate } : p)}
          onCancel={() => setShiftTarget(null)}
          onConfirm={handleConfirmShift}
        />
      )}

      {confirmNotice && (
        <SendNoticeModal holiday={confirmNotice} onCancel={() => setConfirmNotice(null)} onConfirm={handleConfirmSendNotice} />
      )}
    </div>
  );
}
