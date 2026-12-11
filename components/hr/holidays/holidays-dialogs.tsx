"use client";

import { Bell, X } from "lucide-react";
import type { PublicHoliday } from "@/lib/work-schedule";
import { KIND_COLOR, KIND_LABEL } from "./holiday-kinds";
import { fmtDateGB } from "@/lib/format";

// Confirmation modals for Holidays (moved out of the tab unchanged; redesign is Phase 6c).

export function RevokeNoticeModal({ holidayName, onCancel, onConfirm }: { holidayName: string; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-brand-100 dark:border-slate-700 p-6 w-full max-w-sm mx-4">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-white text-base">Revoke Holiday Notice</h3>
            <p className="text-sm text-slate-500 mt-0.5">
              Remove the notification for <strong className="text-slate-700 dark:text-slate-200">{holidayName}</strong>?
            </p>
          </div>
          <button onClick={onCancel} className="text-slate-400 hover:text-slate-600 ml-4 flex-shrink-0">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="rounded-xl border border-rose-100 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 mb-5">
          <p className="text-xs leading-relaxed text-rose-700 dark:text-rose-300">
            Employees will <strong>immediately</strong> lose access to this holiday notification in their bell and the Home page announcements panel. This action cannot be undone — you will need to send a new notice if required.
          </p>
        </div>
        <div className="flex gap-3 justify-end">
          <button onClick={onCancel}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
            Cancel
          </button>
          <button onClick={onConfirm}
            className="rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition flex items-center gap-1.5">
            <Bell className="h-4 w-4" /> Revoke Notice
          </button>
        </div>
      </div>
    </div>
  );
}

export function ShiftHolidayModal({ target, onDateChange, onCancel, onConfirm }: {
  target: { holiday: PublicHoliday; newDate: string };
  onDateChange: (date: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-brand-100 dark:border-slate-700 p-6 w-full max-w-sm mx-4">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-white text-base">Reschedule Holiday</h3>
            <p className="text-sm text-slate-500 mt-0.5">Moving <strong className="text-slate-700 dark:text-slate-300">{target.holiday.name}</strong> from {fmtDateGB(target.holiday.date)}</p>
          </div>
          <button onClick={onCancel} className="text-slate-400 hover:text-slate-600 ml-4 flex-shrink-0">
            <X className="h-5 w-5" />
          </button>
        </div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">New date</label>
        <input
          type="date"
          value={target.newDate}
          onChange={e => onDateChange(e.target.value)}
          className="w-full rounded-xl border border-brand-100 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
        {target.newDate && (
          <p className="mt-1.5 text-xs text-slate-400">
            {new Date(target.newDate + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
          </p>
        )}
        <div className="flex gap-3 justify-end mt-5">
          <button onClick={onCancel}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
            Cancel
          </button>
          <button onClick={onConfirm} disabled={!target.newDate || target.newDate === target.holiday.date}
            className="rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-40 px-4 py-2 text-sm font-semibold text-white transition">
            Confirm Reschedule
          </button>
        </div>
      </div>
    </div>
  );
}

export function SendNoticeModal({ holiday, onCancel, onConfirm }: { holiday: PublicHoliday; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-brand-100 dark:border-slate-700 p-6 w-full max-w-md mx-4">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-white text-base">Send Holiday Notice</h3>
            <p className="text-sm text-slate-500 mt-0.5">Employees will see a bell notification immediately and it stays visible until the holiday passes.</p>
          </div>
          <button onClick={onCancel} className="text-slate-400 hover:text-slate-600 ml-4 flex-shrink-0">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="rounded-xl border border-brand-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4 mb-5 space-y-1">
          <div className="flex items-center gap-2">
            <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${KIND_COLOR[holiday.kind]}`}>{KIND_LABEL[holiday.kind]}</span>
          </div>
          <p className="font-semibold text-slate-900 dark:text-white">{holiday.name}</p>
          <p className="text-sm text-slate-500">
            {new Date(holiday.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
          </p>
          <p className="text-xs text-slate-400 pt-1">
            Urgent badge (unread) during the last <strong className="text-slate-600 dark:text-slate-300">3 days</strong> before the holiday.
          </p>
        </div>
        <div className="flex gap-3 justify-end">
          <button onClick={onCancel}
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">
            Cancel
          </button>
          <button onClick={onConfirm}
            className="rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 transition flex items-center gap-1.5">
            <Bell className="h-4 w-4" /> Send Notice
          </button>
        </div>
      </div>
    </div>
  );
}
