"use client";

import { Check, Clock3, FileText, X } from "lucide-react";
import { readAttendanceRecord, writeAttendanceRecord } from "@/lib/attendance-store";
import { localDateISO, timeLabel } from "@/lib/format";
import { addExcuse, autoDeductDelay, getRemainingExcuseHours, type RequestOwner } from "@/lib/requests-store";
import { deductionLabel } from "@/lib/work-schedule";

export type LatePopupState = {
  kind: "in" | "out";
  delayMinutes: number;
  deductionFrac: number;
  excuseReason: string;
  stampTime: string;
  rawStampHHMM: string;
  scheduledEndTime?: string;
  excuseHours: number;
};

type Props = {
  popup: LatePopupState;
  setPopup: (update: (p: LatePopupState | null) => LatePopupState | null) => void;
  submitted: boolean;
  onSubmitted: () => void;
  owner: RequestOwner;
};

/** Late arrival / early departure: send an excuse or accept the deduction. */
export function LateExcusePopup({ popup: latePopup, setPopup: setLatePopup, submitted: excuseSubmitted, onSubmitted, owner }: Props) {
  const remainingHours = getRemainingExcuseHours(owner);
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {excuseSubmitted ? (
          <div className="flex flex-col items-center gap-3 p-10 text-center">
            <div className="grid h-16 w-16 place-items-center rounded-full bg-emerald-100 dark:bg-emerald-900/30">
              <Check className="h-9 w-9 text-emerald-500" />
            </div>
            <p className="text-lg font-bold text-slate-900 dark:text-white">Excuse submitted</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">Your request is pending manager approval. The deduction will be reversed if approved.</p>
            <button onClick={() => setLatePopup(() => null)} className="mt-2 rounded-xl bg-brand-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 transition">
              Done
            </button>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className={`px-6 py-7 text-center ${latePopup.kind === "out" ? "bg-gradient-to-br from-blue-500 to-blue-600" : "bg-gradient-to-br from-amber-500 to-orange-500"}`}>
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white/20">
                <Clock3 className="h-7 w-7 text-white" />
              </div>
              <h2 className="mt-3 text-xl font-bold text-white">
                {latePopup.kind === "out" ? "You checked out early" : "You checked in late"}
              </h2>
              <p className="mt-0.5 text-sm font-medium text-white/90">
                {latePopup.kind === "out"
                  ? <>Checked out at {latePopup.stampTime}{latePopup.scheduledEndTime && <> · Shift ends {timeLabel(latePopup.scheduledEndTime)}</>}</>
                  : <>Checked in at {latePopup.stampTime}</>
                }
              </p>
              <p className="mt-1 text-sm text-white/80">
                {latePopup.kind === "out" ? "Early by" : "Late by"}{" "}
                <span className="font-semibold">{latePopup.delayMinutes} min</span>
                {latePopup.deductionFrac > 0 && (
                  <> · <span className="font-semibold">{deductionLabel(latePopup.deductionFrac)} deduction</span> will apply</>
                )}
                {remainingHours <= 0 && (
                  <span className="mt-0.5 block text-xs text-white/70">Monthly excuse balance exhausted — deduction applies</span>
                )}
              </p>
            </div>

            {/* Body */}
            <div className="px-6 pt-5 pb-2 space-y-4">
              {/* Hours picker */}
              {(() => {
                const maxHours = Math.min(remainingHours, 4);
                const canExcuse = remainingHours > 0;
                const accentColor = latePopup.kind === "out" ? "bg-brand-400" : "bg-amber-400";
                return canExcuse ? (
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Hours to excuse <span className="normal-case font-normal text-slate-400">({remainingHours}h remaining this month)</span>
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => setLatePopup(p => p ? { ...p, excuseHours: Math.max(0.5, +(p.excuseHours - 0.5).toFixed(1)) } : p)}
                        disabled={latePopup.excuseHours <= 0.5}
                        className="h-10 w-10 rounded-xl border-2 border-slate-200 dark:border-slate-700 text-xl font-bold text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition"
                      >−</button>
                      <div className="flex-1 text-center">
                        <span className="text-2xl font-bold text-slate-900 dark:text-white">{latePopup.excuseHours}h</span>
                        <span className="ml-1.5 text-xs text-slate-400">of {maxHours}h max</span>
                      </div>
                      <button
                        onClick={() => setLatePopup(p => p ? { ...p, excuseHours: Math.min(maxHours, +(p.excuseHours + 0.5).toFixed(1)) } : p)}
                        disabled={latePopup.excuseHours >= maxHours}
                        className="h-10 w-10 rounded-xl border-2 border-slate-200 dark:border-slate-700 text-xl font-bold text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition"
                      >+</button>
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${accentColor}`} style={{ width: `${(latePopup.excuseHours / maxHours) * 100}%` }} />
                    </div>
                  </div>
                ) : null;
              })()}

              {/* Reason */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Excuse reason <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  value={latePopup.excuseReason}
                  onChange={e => setLatePopup(p => p ? { ...p, excuseReason: e.target.value } : p)}
                  placeholder={latePopup.kind === "out" ? "e.g. Family obligation, appointment…" : "e.g. Traffic, medical appointment…"}
                  className="w-full resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 placeholder:text-slate-400 outline-none focus:border-amber-400 transition"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="grid grid-cols-2 gap-3 px-6 pb-6 pt-2">
              <button
                onClick={() => {
                  const today = new Date();
                  addExcuse({
                    employeeId: owner.employeeId,
                    employeeName: owner.employeeName,
                    date: localDateISO(today),
                    slot: latePopup.kind === "out" ? "Evening" : "Morning",
                    reason: latePopup.excuseReason.trim(),
                    hoursUsed: latePopup.excuseHours,
                    delayMinutes: latePopup.delayMinutes,
                    ...(latePopup.kind === "out" && latePopup.scheduledEndTime
                      ? { fromTime: latePopup.rawStampHHMM, toTime: latePopup.scheduledEndTime }
                      : {}),
                  });
                  // Also persist reason to day record so calendar can display it
                  const dayRec = readAttendanceRecord();
                  const noteKey = latePopup.kind === "out" ? "earlyNote" : "deductionNote";
                  writeAttendanceRecord({ ...dayRec, [noteKey]: latePopup.excuseReason.trim() });
                  onSubmitted();
                }}
                disabled={remainingHours <= 0 || !latePopup.excuseReason.trim()}
                className="flex flex-col items-center gap-1.5 rounded-2xl border-2 border-brand-700 bg-brand-700 py-4 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <FileText className="h-6 w-6" />
                Submit Excuse
              </button>
              <button
                onClick={() => {
                  autoDeductDelay(owner, latePopup.delayMinutes);
                  // Persist reason into today's day record so the calendar can display it
                  const rec = readAttendanceRecord();
                  const noteKey = latePopup.kind === "out" ? "earlyNote" : "deductionNote";
                  writeAttendanceRecord({ ...rec, [noteKey]: latePopup.excuseReason.trim() });
                  setLatePopup(() => null);
                }}
                disabled={!latePopup.excuseReason.trim()}
                className="flex flex-col items-center gap-1.5 rounded-2xl border-2 border-slate-200 dark:border-slate-700 py-4 text-sm font-semibold text-slate-600 dark:text-slate-300 transition hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <X className="h-6 w-6 text-slate-400" />
                Accept Deduction
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
