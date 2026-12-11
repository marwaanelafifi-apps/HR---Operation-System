import Link from "next/link";
import { Clock3 } from "lucide-react";
import type { DayRecord } from "@/lib/attendance-store";
import { clockLabel as clock, workedLabel } from "@/lib/attendance-view";
import { deductionsForEmployeeInMonth } from "@/lib/crm-store";
import { localDateISO } from "@/lib/format";
import { hrTabHref } from "@/lib/hr-tabs";
import { formatDistance, type OfficeLocation } from "@/lib/office-location";
import { calcDelayMinutes, deductionForDelay, deductionLabel, type WorkSchedule } from "@/lib/work-schedule";
import { Line } from "./parts";

type TodayProps = {
  employeeId: string;
  record: DayRecord;
  workSchedule: WorkSchedule | null;
  onReset: () => void;
};

/** Shift, stamps, worked time and today's deductions / bonuses. */
export function TodayCard({ employeeId, record, workSchedule, onReset }: TodayProps) {
  const now = new Date();
  const todayISO = localDateISO(now);
  const todayAllAdj = deductionsForEmployeeInMonth(employeeId, now.getFullYear(), now.getMonth()).filter(d => d.date === todayISO);
  const todayCRMDeductions = todayAllAdj.filter(d => (d.kind ?? "deduction") === "deduction");
  const todayCRMBonuses = todayAllAdj.filter(d => d.kind === "bonus");
  const delayMins = record.checkIn && workSchedule ? calcDelayMinutes(record.checkIn.at, workSchedule) : 0;
  const delayDeductFrac = delayMins > 0 ? deductionForDelay(delayMins, workSchedule!) : 0;
  const hasDeductions = todayCRMDeductions.length > 0 || delayDeductFrac > 0;
  const hasBonuses = todayCRMBonuses.length > 0;
  return (
    <section className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-base font-semibold">Today</h2>
      <dl className="mt-4 space-y-3 text-sm">
        {workSchedule && <Line label="Shift" value={(() => { const d = workSchedule.days[new Date().getDay()]; return d ? `${String(d.startHour % 12 || 12).padStart(1)}:${String(d.startMinute).padStart(2,"0")} ${d.startHour < 12 ? "AM" : "PM"} – ${String(d.endHour % 12 || 12)}:${String(d.endMinute).padStart(2,"0")} ${d.endHour < 12 ? "AM" : "PM"}` : "—"; })()} />}
        <Line label="Check-in" value={record.checkIn ? clock(record.checkIn.at) : "—"} note={record.checkIn ? (record.checkIn.waived ? "Waived by admin" : record.checkIn.kind === "field" ? `At ${record.checkIn.meetingZone}${record.checkIn.projectName ? ` · ${record.checkIn.projectName}` : ""}` : record.checkIn.distance !== null ? `${formatDistance(record.checkIn.distance)} from office${record.checkIn.accuracy ? `, ±${Math.round(record.checkIn.accuracy)} m` : ""}` : undefined) : undefined} />
        <Line label="Check-out" value={record.checkOut ? clock(record.checkOut.at) : "—"} note={record.checkOut ? (record.checkOut.kind === "field" ? `At ${record.checkOut.meetingZone}${record.checkOut.projectName ? ` · ${record.checkOut.projectName}` : ""}` : undefined) : undefined} />
        <Line label="Worked" value={workedLabel(record)} />
      </dl>
      {(hasDeductions || hasBonuses) && (
        <div className="mt-4 space-y-2">
          {hasDeductions && (
            <div className="overflow-hidden rounded-xl border border-rose-100 dark:border-rose-900">
              <div className="flex items-center gap-2 bg-rose-50 px-3 py-2 dark:bg-rose-950/40">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-rose-100 text-[10px] font-black text-rose-500 dark:bg-rose-900 dark:text-rose-300">−</span>
                <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">Deductions today</span>
              </div>
              <div className="divide-y divide-rose-50 dark:divide-rose-900/40">
                {delayDeductFrac > 0 && (
                  <div className="flex items-center justify-between gap-3 px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-300" />
                      <span className="truncate text-xs text-slate-600 dark:text-slate-300">Late arrival · {delayMins} min</span>
                    </div>
                    <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-600 dark:bg-rose-900/60 dark:text-rose-300">{deductionLabel(delayDeductFrac)}</span>
                  </div>
                )}
                {todayCRMDeductions.map(d => (
                  <div key={d.id} className="flex items-start justify-between gap-3 px-3 py-2">
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-300" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs text-slate-600 dark:text-slate-300" title={d.reason} dir={/[؀-ۿ]/.test(d.reason) ? "rtl" : "ltr"}>{d.reason}</p>
                        {d.createdAt && <p className="text-[10px] text-slate-400">{new Date(d.createdAt).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit", hour12: true })}</p>}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-600 dark:bg-rose-900/60 dark:text-rose-300">−{d.deductionDays}d</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {hasBonuses && (
            <div className="overflow-hidden rounded-xl border border-emerald-100 dark:border-emerald-900">
              <div className="flex items-center gap-2 bg-emerald-50 px-3 py-2 dark:bg-emerald-950/40">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-[10px] font-black text-emerald-600 dark:bg-emerald-900 dark:text-emerald-300">+</span>
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Bonuses today</span>
              </div>
              <div className="divide-y divide-emerald-50 dark:divide-emerald-900/40">
                {todayCRMBonuses.map(b => (
                  <div key={b.id} className="flex items-start justify-between gap-3 px-3 py-2">
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs text-slate-600 dark:text-slate-300" title={b.reason} dir={/[؀-ۿ]/.test(b.reason) ? "rtl" : "ltr"}>{b.reason}</p>
                        {b.createdAt && <p className="text-[10px] text-slate-400">{new Date(b.createdAt).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit", hour12: true })}</p>}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">+{b.deductionDays}d</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {record.checkIn && <button onClick={onReset} className="mt-4 block text-xs font-semibold text-slate-500 underline-offset-4 hover:text-brand-700 hover:underline">Reset today&apos;s record (demo only)</button>}
      <Link href="/requests?tab=excuse" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300"><Clock3 className="h-4 w-4" />Running late? Request an excuse</Link>
    </section>
  );
}

/** Office name, radius and where HR edits the schedule. */
export function OfficeCard({ office, hasOffice, radius, showSchedule, canEditOffice }: { office: OfficeLocation; hasOffice: boolean; radius: number; showSchedule: boolean; canEditOffice: boolean }) {
  return (
    <section className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-base font-semibold">Office</h2>
      <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{office.name || "—"}</p>
      <p className="mt-0.5 text-xs text-slate-500">{hasOffice ? `Check in within ${radius} m` : "Location not set"}</p>
      {showSchedule && (
        <p className="mt-3 text-xs text-slate-400">
          Schedule set by HR.{canEditOffice && <> <Link href={hrTabHref("office-schedule")} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">Edit in HR › Office &amp; Schedule</Link></>}
        </p>
      )}
    </section>
  );
}
