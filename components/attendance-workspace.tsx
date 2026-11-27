"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, Check, Clock3, Lock, LoaderCircle, LogOut, MapPin, ShieldCheck, Unlock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { distanceMetres, formatDistance, getPosition, loadOffice, loadUnlocks, type GeoFailure, type OfficeLocation } from "@/lib/office-location";
import { autoDeductDelay, confirmFieldCheckIn, getTodayFieldVisits, onRequestsChanged, openVisitsForUser, type VisitRequest } from "@/lib/requests-store";
import { ATTENDANCE_CHANGED } from "@/lib/attendance-store";
import { calcDelayMinutes, deductionForDelay, deductionLabel, isDayOff, loadWorkSchedule, offDaysInMonth, type WorkSchedule } from "@/lib/work-schedule";
import { deductionsForEmployeeInMonth, loadDailyTasks, type CRMDeduction, type DailyTaskType } from "@/lib/crm-store";
import { useIdentity } from "@/components/identity-context";

type Stamp = {
  at: string;
  distance: number | null;
  accuracy?: number | null;
  waived: boolean;
  kind?: "office" | "field";
  meetingId?: string;
  meetingZone?: string;
  projectName?: string;
  lat?: number;
  lng?: number;
};
type DayRecord = { checkIn?: Stamp; checkOut?: Stamp };
type Blocked =
  | { kind: "outside"; distance: number; radius: number; accuracy: number }
  | { kind: "imprecise"; accuracy: number; limit: number }
  | { kind: GeoFailure };

const todayKey = () => { const d = new Date(); return `opshub-demo-attendance-${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
const clock = (iso: string) => new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));

function readRecord(dateStr?: string): DayRecord {
  const key = dateStr ? `opshub-demo-attendance-${dateStr}` : todayKey();
  try { return JSON.parse(window.localStorage.getItem(key) ?? "{}"); } catch { return {}; }
}
function writeRecord(record: DayRecord) {
  try { window.localStorage.setItem(todayKey(), JSON.stringify(record)); } catch { /* storage unavailable */ }
}

function getMonthRecords(year: number, month: number): Record<number, DayRecord> {
  const result: Record<number, DayRecord> = {};
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    result[day] = readRecord(dateStr);
  }
  return result;
}

type Tab = "today" | "month";

export function AttendanceWorkspace() {
  const { employeeId: EMPLOYEE_ID, employeeName: EMPLOYEE_NAME, department: EMPLOYEE_DEPT } = useIdentity();
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("today");
  const [office, setOffice] = useState<OfficeLocation>({ name: "", radius: "150" });
  const [record, setRecord] = useState<DayRecord>({});
  const [unlocked, setUnlocked] = useState(false);
  const [busy, setBusy] = useState<"in" | "out" | null>(null);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [dateLabel, setDateLabel] = useState("");
  const [openVisits, setOpenVisits] = useState<VisitRequest[]>([]);
  const [fieldVisits, setFieldVisits] = useState<{ checkIn: VisitRequest | null; checkOut: VisitRequest | null }>({ checkIn: null, checkOut: null });
  const [stampMode, setStampMode] = useState<"in" | "out" | null>(null);
  const [monthRecords, setMonthRecords] = useState<Record<number, DayRecord>>({});
  const [workSchedule, setWorkSchedule] = useState<WorkSchedule | null>(null);
  const [pendingTasks, setPendingTasks] = useState<DailyTaskType[]>([]);

  const requiresCRMTasks = EMPLOYEE_DEPT === "Sales";

  function refreshPendingTasks() {
    if (!requiresCRMTasks) { setPendingTasks([]); return; }
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`;
    const myTasks = loadDailyTasks().filter(t => t.employeeId === EMPLOYEE_ID && t.date === todayStr);
    const doneTypes = new Set(myTasks.map(t => t.taskType));
    const required: DailyTaskType[] = ["ads", "knowledge", "calls", "rotation"];
    setPendingTasks(required.filter(t => !doneTypes.has(t)));
  }

  useEffect(() => {
    setOffice(loadOffice());
    setRecord(readRecord());
    setUnlocked(Boolean(loadUnlocks()[EMPLOYEE_ID]));
    setWorkSchedule(loadWorkSchedule());
    setDateLabel(new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(new Date()));
    const today = new Date();
    setMonthRecords(getMonthRecords(today.getFullYear(), today.getMonth()));
    const refresh = () => {
      setOpenVisits(openVisitsForUser(EMPLOYEE_NAME));
      setFieldVisits(getTodayFieldVisits(EMPLOYEE_NAME));
      setMonthRecords(getMonthRecords(today.getFullYear(), today.getMonth()));
      refreshPendingTasks();
    };
    refresh();
    const unsubscribe = onRequestsChanged(refresh);
    // Re-read today's stamp if a meeting checkout wrote it from outside this component
    const onAttendanceChanged = () => { setRecord(readRecord()); setMonthRecords(getMonthRecords(today.getFullYear(), today.getMonth())); };
    window.addEventListener(ATTENDANCE_CHANGED, onAttendanceChanged);
    // Re-check pending tasks whenever the attendance page gets focus back
    const onVisible = () => { if (!document.hidden) refreshPendingTasks(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refreshPendingTasks);
    setReady(true);
    return () => {
      unsubscribe();
      window.removeEventListener(ATTENDANCE_CHANGED, onAttendanceChanged);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", refreshPendingTasks);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [EMPLOYEE_ID, EMPLOYEE_NAME, EMPLOYEE_DEPT]);

  const hasOffice = office.lat !== undefined && office.lng !== undefined;
  const radius = Number(office.radius) || 150;
  const done = Boolean(record.checkOut);
  const inside = Boolean(record.checkIn) && !done;

  async function stamp(kind: "in" | "out", fromField: boolean = false) {
    if (kind === "out" && openVisits.length > 0) return; // guard: checkout blocked
    setBlocked(null);
    setBusy(kind);
    setStampMode(null);
    try {
      let distance: number | null = null;
      let accuracy: number | null = null;
      const stampKind: "office" | "field" = fromField ? "field" : "office";
      const meetingId = fromField ? (kind === "in" ? fieldVisits.checkIn?.id : fieldVisits.checkOut?.id) : undefined;
      const meetingZone = fromField ? (kind === "in" ? fieldVisits.checkIn?.zone : fieldVisits.checkOut?.zone) : undefined;
      const projectName = fromField ? (kind === "in" ? fieldVisits.checkIn?.projectName : fieldVisits.checkOut?.projectName) : undefined;

      if (!fromField && !unlocked) {
        const fix = await getPosition();
        // A reading that is less precise than the radius cannot prove presence (Wi-Fi or IP locations can be kilometres off).
        const limit = Math.max(radius, 100);
        if (fix.accuracy > limit) {
          setBlocked({ kind: "imprecise", accuracy: fix.accuracy, limit });
          return;
        }
        distance = distanceMetres(fix, { lat: office.lat!, lng: office.lng! });
        accuracy = fix.accuracy;
        if (distance > radius) {
          setBlocked({ kind: "outside", distance, radius, accuracy: fix.accuracy });
          return;
        }
      }
      const now = new Date().toISOString();

      // Auto-deduct delay from excuse balance if checking in late
      if (kind === "in" && !fromField && !unlocked && workSchedule) {
        const delayMinutes = calcDelayMinutes(now, workSchedule);
        if (delayMinutes > 0) {
          autoDeductDelay(EMPLOYEE_NAME, delayMinutes);
        }
      }

      const next: DayRecord = {
        ...record,
        [kind === "in" ? "checkIn" : "checkOut"]: {
          at: now,
          distance,
          accuracy,
          waived: unlocked,
          kind: stampKind,
          meetingId,
          meetingZone,
          projectName,
        }
      };
      setRecord(next);
      writeRecord(next);

      // If this is a field stamp, confirm it in the visits store
      if (fromField && meetingId) {
        confirmFieldCheckIn(meetingId);
      }
    } catch (failure) {
      setBlocked({ kind: failure as GeoFailure });
    } finally {
      setBusy(null);
    }
  }

  function resetToday() {
    try { window.localStorage.removeItem(todayKey()); } catch { /* storage unavailable */ }
    setRecord({});
    setBlocked(null);
  }

  function lateNote() {
    if (!record.checkIn || !workSchedule) return null;
    const late = calcDelayMinutes(record.checkIn.at, workSchedule);
    if (late <= 0) return "On time";
    const frac = deductionForDelay(late, workSchedule);
    const deduct = frac > 0 ? ` · ${deductionLabel(frac)} deduction` : "";
    return `Late by ${late} min${deduct}`;
  }

  function worked() {
    if (!record.checkIn || !record.checkOut) return "—";
    const minutes = Math.round((new Date(record.checkOut.at).getTime() - new Date(record.checkIn.at).getTime()) / 60000);
    return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
  }

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0B4F4B] dark:text-[#8FD4C6]">{tab === "today" ? dateLabel || " " : "This month"}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">Attendance</h1>
          <p className="mt-1.5 text-sm text-slate-500">{tab === "today" ? "Check in when you arrive at the office. Your location is checked once, only when you tap." : "Your attendance record for this month."}</p>
        </div>
        <div role="tablist" aria-label="View attendance" className="flex gap-1 rounded-2xl border border-[#DCE9E6] bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {(["today", "month"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${tab === t ? "bg-[#0B4F4B] text-white" : "text-slate-500 hover:text-[#0B4F4B] dark:text-slate-400"}`}
            >
              {t === "today" ? "Today" : "This month"}
            </button>
          ))}
        </div>
      </header>

      {tab === "today" && (
        <>
          {ready && !hasOffice && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-900/60 dark:bg-amber-950/30">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div className="flex-1">
                  <h2 className="text-base font-semibold text-amber-900 dark:text-amber-100">Office location is not set yet</h2>
                  <p className="mt-1 text-sm leading-6 text-amber-800 dark:text-amber-200">Check-in needs the office location. An admin sets it once in the Admin panel, under Office location.</p>
                  <Button asChild className="mt-4"><Link href="/admin"><MapPin className="h-4 w-4" />Open Admin panel</Link></Button>
                </div>
              </div>
            </section>
          )}

          <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="rounded-2xl border border-[#DCE9E6] bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={done ? "default" : inside ? "success" : "info"}>{done ? "Day complete" : inside ? "Checked in" : "Not checked in"}</Badge>
            {unlocked && <Badge tone="warning"><Unlock className="mr-1 h-3 w-3" />Location check waived by admin</Badge>}
          </div>

          <h2 className="mt-5 text-4xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">
            {done ? "See you tomorrow" : inside ? `In since ${clock(record.checkIn!.at)}` : "Ready to start?"}
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            {done ? `Worked ${worked()} today.` : inside ? lateNote() : hasOffice ? `Your shift starts at ${workSchedule ? (() => { const d = workSchedule.days[new Date().getDay()]; const h = d.startHour % 12 || 12; const ampm = d.startHour < 12 ? "AM" : "PM"; return `${h}:${String(d.startMinute).padStart(2,"0")} ${ampm}`; })() : "11:00 AM"}.` : "Waiting for the office location."}
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            {!inside && !done && (
              <>
                {fieldVisits.checkIn && stampMode === "in" ? (
                  <div className="flex w-full flex-col gap-2">
                    <Button size="lg" className="w-full" onClick={() => stamp("in", false)} disabled={busy !== null}>
                      {busy === "in" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                      {busy === "in" ? "Checking…" : "Check in at office"}
                    </Button>
                    <Button size="lg" className="w-full bg-[#8FD4C6] text-[#0B4F4B] hover:bg-[#7CCAB8]" onClick={() => stamp("in", true)} disabled={busy !== null}>
                      {busy === "in" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
                      {busy === "in" ? "Checking…" : `Check in at ${fieldVisits.checkIn.zone}`}
                    </Button>
                    <Button variant="outline" size="lg" onClick={() => setStampMode(null)}>Cancel</Button>
                  </div>
                ) : (
                  <Button size="lg" className="min-w-40" onClick={() => fieldVisits.checkIn ? setStampMode("in") : stamp("in")} disabled={!hasOffice || busy !== null}>
                    {busy === "in" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    {busy === "in" ? "Checking location…" : "Check in"}
                  </Button>
                )}
              </>
            )}
            {inside && (
              <>
                {fieldVisits.checkOut && stampMode === "out" ? (
                  <div className="flex w-full flex-col gap-2">
                    <Button size="lg" className="w-full" onClick={() => stamp("out", false)} disabled={busy !== null || openVisits.length > 0 || pendingTasks.length > 0}>
                      {busy === "out" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
                      {busy === "out" ? "Checking…" : "Check out at office"}
                    </Button>
                    <Button size="lg" className="w-full bg-[#8FD4C6] text-[#0B4F4B] hover:bg-[#7CCAB8]" onClick={() => stamp("out", true)} disabled={busy !== null || openVisits.length > 0 || pendingTasks.length > 0}>
                      {busy === "out" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
                      {busy === "out" ? "Checking…" : `Check out at ${fieldVisits.checkOut.zone}`}
                    </Button>
                    <Button variant="outline" size="lg" onClick={() => setStampMode(null)}>Cancel</Button>
                  </div>
                ) : (
                  <Button size="lg" variant="outline" className="min-w-40" onClick={() => fieldVisits.checkOut ? setStampMode("out") : stamp("out")} disabled={busy !== null || openVisits.length > 0 || pendingTasks.length > 0}>
                    {pendingTasks.length > 0 || openVisits.length > 0 ? <Lock className="h-4 w-4" /> : busy === "out" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
                    {pendingTasks.length > 0 ? "Finish daily tasks first" : openVisits.length > 0 ? "Close meetings first" : busy === "out" ? "Checking location…" : "Check out"}
                  </Button>
                )}
              </>
            )}
          </div>

          {inside && pendingTasks.length > 0 && (
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                  {pendingTasks.length} daily CRM task{pendingTasks.length === 1 ? "" : "s"} still pending
                </p>
                <ul className="mt-2 space-y-1 text-xs text-amber-800 dark:text-amber-200">
                  {pendingTasks.map(t => {
                    const labels: Record<DailyTaskType, string> = {
                      ads: "Ads & WhatsApp Campaign",
                      knowledge: "Projects in Market",
                      calls: "Calls",
                      rotation: "Rotation Fresh Leads",
                    };
                    return (
                      <li key={t} className="flex items-center gap-2">
                        <span className="h-1 w-1 rounded-full bg-amber-600" />
                        <strong className="font-semibold">{labels[t]}</strong>
                      </li>
                    );
                  })}
                </ul>
                <Link href="/crm/tasks" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 underline-offset-4 hover:underline dark:text-amber-200">
                  Finish them in Daily Tasks →
                </Link>
              </div>
            </div>
          )}

          {inside && openVisits.length > 0 && (
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                  {openVisits.length} meeting{openVisits.length === 1 ? "" : "s"} still need outcome notes
                </p>
                <ul className="mt-2 space-y-1 text-xs text-amber-800 dark:text-amber-200">
                  {openVisits.map(v => (
                    <li key={v.id} className="flex items-center gap-2">
                      <span className="h-1 w-1 rounded-full bg-amber-600" />
                      <strong className="font-semibold">{v.projectName}</strong>
                      <span>· {v.clientName} · {v.date}</span>
                    </li>
                  ))}
                </ul>
                <Link href="/meetings" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 underline-offset-4 hover:underline dark:text-amber-200">
                  Go close them in Meetings →
                </Link>
              </div>
            </div>
          )}

          {blocked && <BlockedMessage blocked={blocked} />}

          <p className="mt-8 flex items-center gap-2 text-xs text-slate-400"><ShieldCheck className="h-4 w-4" />Only you and authorised managers see your record. Saved in this browser only (demo).</p>
        </section>

        <aside className="space-y-4">
          {(() => {
            const now = new Date();
            const todayISO = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
            const todayAllAdj = deductionsForEmployeeInMonth(EMPLOYEE_ID, now.getFullYear(), now.getMonth()).filter(d => d.date === todayISO);
            const todayCRMDeductions = todayAllAdj.filter(d => (d.kind ?? "deduction") === "deduction");
            const todayCRMBonuses = todayAllAdj.filter(d => d.kind === "bonus");
            const delayMins = record.checkIn && workSchedule ? calcDelayMinutes(record.checkIn.at, workSchedule) : 0;
            const delayDeductFrac = delayMins > 0 ? deductionForDelay(delayMins, workSchedule!) : 0;
            const hasDeductions = todayCRMDeductions.length > 0 || delayDeductFrac > 0;
            const hasBonuses = todayCRMBonuses.length > 0;
            return (
              <section className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-base font-semibold">Today</h2>
                <dl className="mt-4 space-y-3 text-sm">
                  {workSchedule && <Line label="Shift" value={(() => { const d = workSchedule.days[new Date().getDay()]; return d ? `${String(d.startHour % 12 || 12).padStart(1)}:${String(d.startMinute).padStart(2,"0")} ${d.startHour < 12 ? "AM" : "PM"} – ${String(d.endHour % 12 || 12)}:${String(d.endMinute).padStart(2,"0")} ${d.endHour < 12 ? "AM" : "PM"}` : "—"; })()} />}
                  <Line label="Check-in" value={record.checkIn ? clock(record.checkIn.at) : "—"} note={record.checkIn ? (record.checkIn.waived ? "Waived by admin" : record.checkIn.kind === "field" ? `At ${record.checkIn.meetingZone}${record.checkIn.projectName ? ` · ${record.checkIn.projectName}` : ""}` : record.checkIn.distance !== null ? `${formatDistance(record.checkIn.distance)} from office${record.checkIn.accuracy ? `, ±${Math.round(record.checkIn.accuracy)} m` : ""}` : undefined) : undefined} />
                  <Line label="Check-out" value={record.checkOut ? clock(record.checkOut.at) : "—"} note={record.checkOut ? (record.checkOut.kind === "field" ? `At ${record.checkOut.meetingZone}${record.checkOut.projectName ? ` · ${record.checkOut.projectName}` : ""}` : undefined) : undefined} />
                  <Line label="Worked" value={worked()} />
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
                {record.checkIn && <button onClick={resetToday} className="mt-4 block text-xs font-semibold text-slate-500 underline-offset-4 hover:text-[#0B4F4B] hover:underline">Reset today&apos;s record (demo only)</button>}
                <Link href="/requests/excuse" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#0B4F4B] hover:underline dark:text-[#8FD4C6]"><Clock3 className="h-4 w-4" />Running late? Request an excuse</Link>
              </section>
            );
          })()}

          <section className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold">Office</h2>
            <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{office.name || "—"}</p>
            <p className="mt-0.5 text-xs text-slate-500">{hasOffice ? `Check in within ${radius} m` : "Location not set"}</p>
            {workSchedule && (
              <p className="mt-3 text-xs text-slate-400">
                Schedule configured by admin. <Link href="/admin" className="font-semibold text-[#0B4F4B] hover:underline dark:text-[#8FD4C6]">Edit in Admin → Work schedule</Link>
              </p>
            )}
          </section>
        </aside>
      </div>
        </>
      )}

      {tab === "month" && ready && workSchedule && (
        <MonthView monthRecords={monthRecords} workSchedule={workSchedule} crmDeductions={deductionsForEmployeeInMonth(EMPLOYEE_ID, new Date().getFullYear(), new Date().getMonth())} />
      )}
    </div>
  );
}

function MonthView({ monthRecords, workSchedule, crmDeductions = [] }: { monthRecords: Record<number, DayRecord>; workSchedule: WorkSchedule; crmDeductions?: CRMDeduction[] }) {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const offDays = offDaysInMonth(year, month, workSchedule);

  const stats = Object.entries(monthRecords).reduce((acc, [dayStr, record]) => {
    const dayNum = parseInt(dayStr, 10);
    const isWorkday = !offDays.has(dayNum);

    if (record.checkIn) {
      acc.daysPresent++;
      if (isWorkday) {
        const dm = calcDelayMinutes(record.checkIn.at, workSchedule);
        if (dm > 0) { acc.lateDays++; acc.totalLateMinutes += dm; }
      }
    }
    if (record.checkIn && record.checkOut) {
      acc.totalMinutes += Math.round((new Date(record.checkOut.at).getTime() - new Date(record.checkIn.at).getTime()) / 60000);
    }
    return acc;
  }, { daysPresent: 0, lateDays: 0, totalLateMinutes: 0, totalMinutes: 0 });

  const absenceDays = Array.from({ length: daysInMonth }, (_, i) => i + 1).filter(d => !offDays.has(d) && !monthRecords[d]?.checkIn);
  const totalCRMDeductionDays = crmDeductions.filter(d => (d.kind ?? "deduction") === "deduction").reduce((s, d) => s + d.deductionDays, 0);
  const totalCRMBonusDays = crmDeductions.filter(d => d.kind === "bonus").reduce((s, d) => s + d.deductionDays, 0);
  const totalDelayDeductionDays = Object.entries(monthRecords).reduce((acc, [dayStr, rec]) => {
    const dayNum = parseInt(dayStr, 10);
    if (!rec?.checkIn || offDays.has(dayNum)) return acc;
    const dm = calcDelayMinutes(rec.checkIn.at, workSchedule);
    return dm > 0 ? acc + deductionForDelay(dm, workSchedule) : acc;
  }, 0);
  const rawDeductionDays = +(totalCRMDeductionDays + totalDelayDeductionDays).toFixed(2);
  const netDays = +(rawDeductionDays - totalCRMBonusDays).toFixed(2);

  return (
    <div className="space-y-6">
      {/* Row 1 — attendance stats */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Days present</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-600">{stats.daysPresent}</p>
          <p className="text-xs text-slate-400">of {daysInMonth} days</p>
        </div>
        <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Days late</p>
          <p className="mt-2 text-2xl font-semibold text-amber-600">{stats.lateDays}</p>
          <p className="text-xs text-slate-400">{stats.totalLateMinutes > 0 ? `${Math.floor(stats.totalLateMinutes / stats.lateDays)}` : "0"} min avg</p>
        </div>
        <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Days absent</p>
          <p className="mt-2 text-2xl font-semibold text-rose-600">{absenceDays.length}</p>
          <p className="text-xs text-slate-400">without record</p>
        </div>
        <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total hours</p>
          <p className="mt-2 text-2xl font-semibold text-slate-950 dark:text-white">{Math.floor(stats.totalMinutes / 60)}</p>
          <p className="text-xs text-slate-400">{stats.daysPresent > 0 ? (stats.totalMinutes / stats.daysPresent / 60).toFixed(1) : "0"} avg / day</p>
        </div>
      </div>

      {/* Row 2 — payroll adjustments */}
      <div className="grid gap-3 sm:grid-cols-3">
        {/* Deductions */}
        <div className={`rounded-2xl border p-5 ${rawDeductionDays > 0 ? "border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30" : "border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Deductions</p>
          <p className={`mt-2 text-2xl font-semibold ${rawDeductionDays > 0 ? "text-rose-600" : "text-slate-400"}`}>
            {rawDeductionDays > 0 ? `-${rawDeductionDays}d` : "—"}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            {totalCRMDeductionDays > 0 && `${totalCRMDeductionDays}d mgmt`}
            {totalCRMDeductionDays > 0 && totalDelayDeductionDays > 0 && " + "}
            {totalDelayDeductionDays > 0 && `${totalDelayDeductionDays.toFixed(2)}d late`}
            {rawDeductionDays === 0 && "none this month"}
          </p>
        </div>

        {/* Bonuses */}
        <div className={`rounded-2xl border p-5 ${totalCRMBonusDays > 0 ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30" : "border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bonuses</p>
          <p className={`mt-2 text-2xl font-semibold ${totalCRMBonusDays > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400"}`}>
            {totalCRMBonusDays > 0 ? `+${totalCRMBonusDays}d` : "—"}
          </p>
          <p className="text-xs text-slate-400">{totalCRMBonusDays > 0 ? "this month" : "none this month"}</p>
        </div>

        {/* Net balance */}
        <div className={`rounded-2xl border p-5 ${netDays > 0 ? "border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30" : netDays < 0 ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30" : "border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Net balance</p>
          <p className={`mt-2 text-2xl font-semibold ${netDays > 0 ? "text-rose-600" : netDays < 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400"}`}>
            {netDays > 0 ? `-${netDays}d` : netDays < 0 ? `+${Math.abs(netDays)}d` : "0"}
          </p>
          <p className="text-xs text-slate-400">
            {netDays === 0 && rawDeductionDays === 0 && "no adjustments"}
            {netDays === 0 && rawDeductionDays > 0 && "bonuses offset deductions"}
            {netDays > 0 && `after ${totalCRMBonusDays > 0 ? `${totalCRMBonusDays}d bonus` : "no bonus"}`}
            {netDays < 0 && "net positive this month"}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-[#DCE9E6] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold text-slate-950 dark:text-white mb-4">Calendar</h2>
        <div className="grid grid-cols-7 gap-2">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
            <div key={day} className="text-center text-xs font-semibold text-slate-500 py-2">{day}</div>
          ))}
          {/* Empty cells for first-day offset */}
          {Array.from({ length: new Date(year, month, 1).getDay() }, (_, i) => <div key={`e${i}`} />)}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const dayNum = i + 1;
            const rec = monthRecords[dayNum];
            const isToday = dayNum === today.getDate();
            const isOff = offDays.has(dayNum);
            const dm = rec?.checkIn && !isOff ? calcDelayMinutes(rec.checkIn.at, workSchedule) : 0;
            const deductFrac = dm > 0 ? deductionForDelay(dm, workSchedule) : 0;
            const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
            const dayCRMDeductions = crmDeductions.filter(d => d.date === ds && (d.kind ?? "deduction") === "deduction");
            const dayCRMBonuses = crmDeductions.filter(d => d.date === ds && d.kind === "bonus");

            const bgColor = isOff ? "bg-slate-100 dark:bg-slate-700" :
              dm > 0 ? "bg-amber-50 dark:bg-amber-950/30" :
              rec?.checkIn && rec?.checkOut ? "bg-emerald-50 dark:bg-emerald-950/30" :
              rec?.checkIn ? "bg-blue-50 dark:bg-blue-950/30" :
              "bg-rose-50 dark:bg-rose-950/30";
            const textColor = isOff ? "text-slate-400" :
              dm > 0 ? "text-amber-900 dark:text-amber-100" :
              rec?.checkIn && rec?.checkOut ? "text-emerald-900 dark:text-emerald-100" :
              rec?.checkIn ? "text-blue-900 dark:text-blue-100" :
              "text-rose-900 dark:text-rose-100";
            const borderColor = isToday ? "border-[#0B4F4B] dark:border-[#8FD4C6]" : "border-[#DCE9E6] dark:border-slate-700";

            return (
              <div key={dayNum} className={`rounded-lg border ${borderColor} ${bgColor} p-3 text-center min-h-[100px] flex flex-col justify-between`}>
                <p className={`text-sm font-semibold ${textColor} ${isToday ? "ring-2 ring-[#0B4F4B] rounded-full w-6 h-6 flex items-center justify-center mx-auto" : ""}`}>
                  {dayNum}
                </p>
                {rec?.checkIn && (
                  <div className="text-xs space-y-0.5">
                    {dm > 0 && (
                      <p className="rounded px-1.5 py-0.5 bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-100 font-semibold">
                        +{dm}m{deductFrac > 0 ? ` · ${deductionLabel(deductFrac)}` : ""}
                      </p>
                    )}
                    <p className={textColor}>{clock(rec.checkIn.at)}{rec.checkOut && ` → ${clock(rec.checkOut.at)}`}</p>
                    {rec.checkOut && <p className="text-slate-500">{Math.floor((new Date(rec.checkOut.at).getTime() - new Date(rec.checkIn.at).getTime()) / 3600000)}h</p>}
                  </div>
                )}
                {(dayCRMDeductions.length > 0 || dayCRMBonuses.length > 0) && (
                  <div className="mt-1 space-y-0.5">
                    {dayCRMDeductions.map(d => (
                      <p key={d.id} className="rounded px-1.5 py-0.5 bg-rose-200 text-rose-900 dark:bg-rose-900 dark:text-rose-100 text-xs font-semibold">
                        -{d.deductionDays}d
                      </p>
                    ))}
                    {dayCRMBonuses.map(b => (
                      <p key={b.id} className="rounded px-1.5 py-0.5 bg-emerald-200 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100 text-xs font-semibold">
                        +{b.deductionDays}d
                      </p>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Line({ label, value, note }: { label: string; value: string; note?: string }) {
  return <div className="flex items-baseline justify-between gap-3"><dt className="text-slate-500">{label}</dt><dd className="text-right font-semibold text-slate-900 dark:text-white">{value}{note && <span className="block text-xs font-normal text-slate-400">{note}</span>}</dd></div>;
}

function BlockedMessage({ blocked }: { blocked: Blocked }) {
  const copy = blocked.kind === "outside"
    ? { title: "You are too far from the office", body: `You are about ${formatDistance(blocked.distance)} away. Check-in works within ${blocked.radius} m. If you have an excuse, ask the CEO or GM to unlock your attendance.` }
    : blocked.kind === "imprecise"
      ? { title: "Your location is not precise enough", body: `Your device located you only to within about ${formatDistance(blocked.accuracy)}, and check-in needs ${blocked.limit} m or better. Computers often locate by Wi-Fi or internet address and can be kilometres off. Try again on your phone with precise location turned on.` }
    : blocked.kind === "denied"
      ? { title: "Location is turned off", body: "Allow location for this site in your browser settings, then try again. Check-in needs your location." }
      : blocked.kind === "timeout"
        ? { title: "Location took too long", body: "Move near a window or turn on Wi-Fi, then try again." }
        : blocked.kind === "unsupported"
          ? { title: "This browser has no location support", body: "Open the app in Chrome, Safari or Edge." }
          : { title: "Location is unavailable", body: "Your device could not find its position. Try again in a moment." };
  return (
    <div role="alert" className="mt-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900/60 dark:bg-rose-950/30">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
      <div><p className="text-sm font-semibold text-rose-900 dark:text-rose-100">{copy.title}</p><p className="mt-1 text-sm leading-6 text-rose-800 dark:text-rose-200">{copy.body}</p></div>
    </div>
  );
}
