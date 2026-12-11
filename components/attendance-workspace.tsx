"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, Check, Clock3, FileText, Lock, LoaderCircle, LogOut, MapPin, ShieldCheck, Unlock, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { distanceMetres, formatDistance, getPosition, loadOffice, loadUnlocks, type GeoFailure, type OfficeLocation } from "@/lib/office-location";
import { addExcuse, autoDeductDelay, confirmFieldCheckIn, getTodayFieldVisits, getRemainingExcuseHours, onRequestsChanged, openVisitsForUser, type VisitRequest } from "@/lib/requests-store";
import { fmtDateGB, localDateISO, timeLabel } from "@/lib/format";
import { ATTENDANCE_CHANGED, loadMonthRecords, readAttendanceRecord, writeAttendanceRecord, type DayRecord } from "@/lib/attendance-store";
import { calcDelayMinutes, calcEarlyMinutes, deductionForDelay, deductionLabel, getHolidayName, loadWorkSchedule, offDaysInMonth, shiftEndHHMM, type WorkSchedule } from "@/lib/work-schedule";
import { deductionsForEmployeeInMonth, loadDailyTasks, type CRMDeduction, type DailyTaskType } from "@/lib/crm-store";
import { useIdentity } from "@/components/identity-context";
import { canAccessRoute } from "@/lib/access";
import { hrTabHref } from "@/lib/hr-tabs";

type Blocked =
  | { kind: "outside"; distance: number; radius: number; accuracy: number }
  | { kind: "imprecise"; accuracy: number; limit: number }
  | { kind: GeoFailure };

const clock = (iso: string) => new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));

type Tab = "today" | "month";

export function AttendanceWorkspace() {
  const { employeeId: EMPLOYEE_ID, employeeName: EMPLOYEE_NAME, department: EMPLOYEE_DEPT, employeeRole } = useIdentity();
  // Only people who can open HR get a link to the office settings.
  const canEditOffice = canAccessRoute("/hr", employeeRole);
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
  const [latePopup, setLatePopup] = useState<{ kind: "in" | "out"; delayMinutes: number; deductionFrac: number; excuseReason: string; stampTime: string; rawStampHHMM: string; scheduledEndTime?: string; excuseHours: number } | null>(null);
  const [excuseSubmitted, setExcuseSubmitted] = useState(false);
  const [pendingTasks, setPendingTasks] = useState<DailyTaskType[]>([]);

  const requiresCRMTasks = EMPLOYEE_DEPT === "Sales";

  function refreshPendingTasks() {
    if (!requiresCRMTasks) { setPendingTasks([]); return; }
    const todayStr = localDateISO();
    const myTasks = loadDailyTasks().filter(t => t.employeeId === EMPLOYEE_ID && t.date === todayStr);
    const doneTypes = new Set(myTasks.map(t => t.taskType));
    const required: DailyTaskType[] = ["ads", "knowledge", "calls", "rotation"];
    setPendingTasks(required.filter(t => !doneTypes.has(t)));
  }

  useEffect(() => {
    setOffice(loadOffice());
    setRecord(readAttendanceRecord());
    setUnlocked(Boolean(loadUnlocks()[EMPLOYEE_ID]));
    setWorkSchedule(loadWorkSchedule());
    setDateLabel(new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(new Date()));
    const today = new Date();
    setMonthRecords(loadMonthRecords(today.getFullYear(), today.getMonth()));
    const refresh = () => {
      setOpenVisits(openVisitsForUser(EMPLOYEE_NAME));
      setFieldVisits(getTodayFieldVisits(EMPLOYEE_NAME));
      setMonthRecords(loadMonthRecords(today.getFullYear(), today.getMonth()));
      refreshPendingTasks();
    };
    refresh();
    const unsubscribe = onRequestsChanged(refresh);
    // Re-read today's stamp if a meeting checkout wrote it from outside this component
    const onAttendanceChanged = () => { setRecord(readAttendanceRecord()); setMonthRecords(loadMonthRecords(today.getFullYear(), today.getMonth())); };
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

      // Show late-arrival / early-departure popup; deduction happens only after user chooses
      if (!fromField && !unlocked && workSchedule) {
        if (kind === "in") {
          const delayMinutes = calcDelayMinutes(now, workSchedule);
          if (delayMinutes > 0) {
            const deductionFrac = deductionForDelay(delayMinutes, workSchedule);
            const nowDate = new Date(now);
            const hh = String(nowDate.getHours()).padStart(2, "0");
            const mm = String(nowDate.getMinutes()).padStart(2, "0");
            const remaining = getRemainingExcuseHours({ employeeId: EMPLOYEE_ID, employeeName: EMPLOYEE_NAME });
            const rawHours = Math.max(0.5, Math.ceil((delayMinutes / 60) * 2) / 2);
            const defaultHours = Math.min(rawHours, remaining, 4);
            setLatePopup({ kind: "in", delayMinutes, deductionFrac, excuseReason: "", stampTime: timeLabel(`${hh}:${mm}`), rawStampHHMM: `${hh}:${mm}`, excuseHours: defaultHours });
            setExcuseSubmitted(false);
          }
        } else {
          const earlyMinutes = calcEarlyMinutes(now, workSchedule);
          // Skip popup if employee has an approved field meeting today (meeting counts as work)
          const hasMeetingToday = openVisitsForUser(EMPLOYEE_NAME).some(v => v.date === now.slice(0, 10));
          if (earlyMinutes > 0 && !hasMeetingToday) {
            const deductionFrac = deductionForDelay(earlyMinutes, workSchedule);
            const nowDate = new Date(now);
            const hh = String(nowDate.getHours()).padStart(2, "0");
            const mm = String(nowDate.getMinutes()).padStart(2, "0");
            const remaining = getRemainingExcuseHours({ employeeId: EMPLOYEE_ID, employeeName: EMPLOYEE_NAME });
            const rawHours = Math.max(0.5, Math.ceil((earlyMinutes / 60) * 2) / 2);
            const defaultHours = Math.min(rawHours, remaining, 4);
            setLatePopup({ kind: "out", delayMinutes: earlyMinutes, deductionFrac, excuseReason: "", stampTime: timeLabel(`${hh}:${mm}`), rawStampHHMM: `${hh}:${mm}`, scheduledEndTime: shiftEndHHMM(now, workSchedule), excuseHours: defaultHours });
            setExcuseSubmitted(false);
          }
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
      writeAttendanceRecord(next);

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
    writeAttendanceRecord({});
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
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700 dark:text-brand-300">{tab === "today" ? dateLabel || " " : "This month"}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">Attendance</h1>
          <p className="mt-1.5 text-sm text-slate-500">{tab === "today" ? "Check in when you arrive at the office. Your location is checked once, only when you tap." : "Your attendance record for this month."}</p>
        </div>
        <div role="tablist" aria-label="View attendance" className="flex gap-1 rounded-2xl border border-brand-100 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {(["today", "month"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${tab === t ? "bg-brand-700 text-white" : "text-slate-500 hover:text-brand-700 dark:text-slate-400"}`}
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
                  <p className="mt-1 text-sm leading-6 text-amber-800 dark:text-amber-200">
                    {canEditOffice
                      ? "Check-in needs the office location. Set it once in HR › Office & Schedule."
                      : "Check-in needs the office location. HR sets it once in HR › Office & Schedule; ask them to add it."}
                  </p>
                  {canEditOffice && <Button asChild className="mt-4"><Link href={hrTabHref("office-schedule")}><MapPin className="h-4 w-4" />Open Office &amp; Schedule</Link></Button>}
                </div>
              </div>
            </section>
          )}

          <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="rounded-2xl border border-brand-100 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:p-8">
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
                    <Button size="lg" className="w-full bg-brand-300 text-brand-700 hover:bg-brand-400" onClick={() => stamp("in", true)} disabled={busy !== null}>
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
                    <Button size="lg" className="w-full bg-brand-300 text-brand-700 hover:bg-brand-400" onClick={() => stamp("out", true)} disabled={busy !== null || openVisits.length > 0 || pendingTasks.length > 0}>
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
                      <span>· {v.clientName} · {fmtDateGB(v.date)}</span>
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
            const todayISO = localDateISO(now);
            const todayAllAdj = deductionsForEmployeeInMonth(EMPLOYEE_ID, now.getFullYear(), now.getMonth()).filter(d => d.date === todayISO);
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
                {record.checkIn && <button onClick={resetToday} className="mt-4 block text-xs font-semibold text-slate-500 underline-offset-4 hover:text-brand-700 hover:underline">Reset today&apos;s record (demo only)</button>}
                <Link href="/requests?tab=excuse" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300"><Clock3 className="h-4 w-4" />Running late? Request an excuse</Link>
              </section>
            );
          })()}

          <section className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold">Office</h2>
            <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{office.name || "—"}</p>
            <p className="mt-0.5 text-xs text-slate-500">{hasOffice ? `Check in within ${radius} m` : "Location not set"}</p>
            {workSchedule && (
              <p className="mt-3 text-xs text-slate-400">
                Schedule set by HR.{canEditOffice && <> <Link href={hrTabHref("office-schedule")} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">Edit in HR › Office &amp; Schedule</Link></>}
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

      {/* ── Late-arrival / Early-departure popup ── */}
      {latePopup && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            {excuseSubmitted ? (
              <div className="flex flex-col items-center gap-3 p-10 text-center">
                <div className="grid h-16 w-16 place-items-center rounded-full bg-emerald-100 dark:bg-emerald-900/30">
                  <Check className="h-9 w-9 text-emerald-500" />
                </div>
                <p className="text-lg font-bold text-slate-900 dark:text-white">Excuse submitted</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">Your request is pending manager approval. The deduction will be reversed if approved.</p>
                <button onClick={() => setLatePopup(null)} className="mt-2 rounded-xl bg-brand-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 transition">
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
                  {(() => {
                    const remaining = getRemainingExcuseHours({ employeeId: EMPLOYEE_ID, employeeName: EMPLOYEE_NAME });
                    return (
                      <p className="mt-1 text-sm text-white/80">
                        {latePopup.kind === "out" ? "Early by" : "Late by"}{" "}
                        <span className="font-semibold">{latePopup.delayMinutes} min</span>
                        {latePopup.deductionFrac > 0 && (
                          <> · <span className="font-semibold">{deductionLabel(latePopup.deductionFrac)} deduction</span> will apply</>
                        )}
                        {remaining <= 0 && (
                          <span className="mt-0.5 block text-xs text-white/70">Monthly excuse balance exhausted — deduction applies</span>
                        )}
                      </p>
                    );
                  })()}
                </div>

                {/* Body */}
                <div className="px-6 pt-5 pb-2 space-y-4">
                  {/* Hours picker */}
                  {(() => {
                    const remaining = getRemainingExcuseHours({ employeeId: EMPLOYEE_ID, employeeName: EMPLOYEE_NAME });
                    const maxHours = Math.min(remaining, 4);
                    const canExcuse = remaining > 0;
                    const accentColor = latePopup.kind === "out" ? "bg-brand-400" : "bg-amber-400";
                    return canExcuse ? (
                      <div>
                        <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Hours to excuse <span className="normal-case font-normal text-slate-400">({remaining}h remaining this month)</span>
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
                        employeeId: EMPLOYEE_ID,
                        employeeName: EMPLOYEE_NAME,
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
                      setExcuseSubmitted(true);
                    }}
                    disabled={getRemainingExcuseHours({ employeeId: EMPLOYEE_ID, employeeName: EMPLOYEE_NAME }) <= 0 || !latePopup.excuseReason.trim()}
                    className="flex flex-col items-center gap-1.5 rounded-2xl border-2 border-brand-700 bg-brand-700 py-4 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <FileText className="h-6 w-6" />
                    Submit Excuse
                  </button>
                  <button
                    onClick={() => {
                      autoDeductDelay({ employeeId: EMPLOYEE_ID, employeeName: EMPLOYEE_NAME }, latePopup.delayMinutes);
                      // Persist reason into today's day record so the calendar can display it
                      const rec = readAttendanceRecord();
                      const noteKey = latePopup.kind === "out" ? "earlyNote" : "deductionNote";
                      writeAttendanceRecord({ ...rec, [noteKey]: latePopup.excuseReason.trim() });
                      setLatePopup(null);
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
      )}
    </div>
  );
}

const colorMap = {
  amber: { bg: "bg-amber-50 dark:bg-amber-950/30", border: "border-amber-200 dark:border-amber-800", title: "text-amber-800 dark:text-amber-200", sub: "text-amber-700 dark:text-amber-300", note: "text-amber-900 dark:text-amber-100", div: "border-amber-200 dark:border-amber-800", btn: "text-amber-600 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-200" },
  blue:  { bg: "bg-blue-50 dark:bg-blue-950/30",   border: "border-blue-200 dark:border-blue-800",   title: "text-blue-800 dark:text-blue-200",   sub: "text-blue-700 dark:text-blue-300",   note: "text-blue-900 dark:text-blue-100",   div: "border-blue-200 dark:border-blue-800",   btn: "text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-200"   },
};

function DayNoteCard({ color, title, sub, note, noteKey, dateStr }: { color: "amber" | "blue"; title: string; sub?: string; note?: string; noteKey: "deductionNote" | "earlyNote"; dateStr: string }) {
  const c = colorMap[color];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note ?? "");
  // Keep draft in sync when note prop changes (e.g. parent re-reads)
  useEffect(() => { if (!editing) setDraft(note ?? ""); }, [note, editing]);
  function save() {
    const rec = readAttendanceRecord(dateStr);
    writeAttendanceRecord({ ...rec, [noteKey]: draft.trim() }, dateStr);
    setEditing(false);
  }
  return (
    <div className={`rounded-xl ${c.bg} border ${c.border} px-4 py-3 space-y-1`}>
      <p className={`font-semibold ${c.title}`}>{title}</p>
      {sub && <p className={`text-xs ${c.sub}`}>{sub}</p>}
      {editing ? (
        <div className="mt-2 space-y-2">
          <textarea
            rows={2}
            autoFocus
            value={draft}
            onChange={e => setDraft(e.target.value)}
            placeholder="Enter reason…"
            className="w-full resize-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 outline-none focus:border-amber-400"
          />
          <div className="flex gap-2">
            <button onClick={save} className="rounded-lg bg-brand-700 px-3 py-1 text-xs font-semibold text-white hover:bg-brand-800">Save</button>
            <button onClick={() => { setDraft(note ?? ""); setEditing(false); }} className="text-xs text-slate-500 hover:text-slate-700">Cancel</button>
          </div>
        </div>
      ) : (
        <div className={`mt-1 border-t ${c.div} pt-1 flex items-start justify-between gap-2`}>
          <p className={`text-xs ${c.note}`}>{note ? `Reason: ${note}` : <span className="italic text-slate-400">No reason added</span>}</p>
          <button onClick={() => { setDraft(note ?? ""); setEditing(true); }} className={`shrink-0 text-xs underline underline-offset-2 ${c.btn}`}>Edit</button>
        </div>
      )}
    </div>
  );
}

function MonthView({ monthRecords, workSchedule, crmDeductions = [] }: { monthRecords: Record<number, DayRecord>; workSchedule: WorkSchedule; crmDeductions?: CRMDeduction[] }) {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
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
        <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Days present</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-600">{stats.daysPresent}</p>
          <p className="text-xs text-slate-400">of {daysInMonth} days</p>
        </div>
        <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Days late</p>
          <p className="mt-2 text-2xl font-semibold text-amber-600">{stats.lateDays}</p>
          <p className="text-xs text-slate-400">{stats.totalLateMinutes > 0 ? `${Math.floor(stats.totalLateMinutes / stats.lateDays)}` : "0"} min avg</p>
        </div>
        <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Days absent</p>
          <p className="mt-2 text-2xl font-semibold text-rose-600">{absenceDays.length}</p>
          <p className="text-xs text-slate-400">without record</p>
        </div>
        <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total hours</p>
          <p className="mt-2 text-2xl font-semibold text-slate-950 dark:text-white">{Math.floor(stats.totalMinutes / 60)}</p>
          <p className="text-xs text-slate-400">{stats.daysPresent > 0 ? (stats.totalMinutes / stats.daysPresent / 60).toFixed(1) : "0"} avg / day</p>
        </div>
      </div>

      {/* Row 2 — payroll adjustments */}
      <div className="grid gap-3 sm:grid-cols-3">
        {/* Deductions */}
        <div className={`rounded-2xl border p-5 ${rawDeductionDays > 0 ? "border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30" : "border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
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
        <div className={`rounded-2xl border p-5 ${totalCRMBonusDays > 0 ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30" : "border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bonuses</p>
          <p className={`mt-2 text-2xl font-semibold ${totalCRMBonusDays > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400"}`}>
            {totalCRMBonusDays > 0 ? `+${totalCRMBonusDays}d` : "—"}
          </p>
          <p className="text-xs text-slate-400">{totalCRMBonusDays > 0 ? "this month" : "none this month"}</p>
        </div>

        {/* Net balance */}
        <div className={`rounded-2xl border p-5 ${netDays > 0 ? "border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30" : netDays < 0 ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30" : "border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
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

      <div className="rounded-2xl border border-brand-100 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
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
            const borderColor = isToday ? "border-brand-700 dark:border-brand-300" : "border-brand-100 dark:border-slate-700";

            const holidayName = isOff ? getHolidayName(ds, workSchedule) : null;
            const hasDetail = dm > 0 || dayCRMDeductions.length > 0 || dayCRMBonuses.length > 0;
            return (
              <div
                key={dayNum}
                onClick={() => hasDetail && setSelectedDay(dayNum)}
                className={`rounded-lg border ${borderColor} ${bgColor} p-3 text-center min-h-[100px] flex flex-col justify-between ${hasDetail ? "cursor-pointer hover:ring-2 hover:ring-brand-700/40 transition" : ""}`}
              >
                <p className={`text-sm font-semibold ${textColor} ${isToday ? "ring-2 ring-brand-700 rounded-full w-6 h-6 flex items-center justify-center mx-auto" : ""}`}>
                  {dayNum}
                </p>
                {holidayName && (
                  <p className="mt-0.5 inline-block rounded-md bg-teal-100 dark:bg-teal-900/40 px-1 py-0.5 text-[9px] font-semibold leading-tight text-teal-700 dark:text-teal-300 truncate max-w-full" title={holidayName}>{holidayName}</p>
                )}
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

      {/* ── Day detail modal ── */}
      {selectedDay !== null && (() => {
        const dayNum = selectedDay;
        // Read fresh from localStorage so we always see the latest note (not a stale prop snapshot)
        const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
        const rec = readAttendanceRecord(ds);
        const dm = rec?.checkIn ? calcDelayMinutes(rec.checkIn.at, workSchedule) : 0;
        const deductFrac = dm > 0 ? deductionForDelay(dm, workSchedule) : 0;
        const dayCRMDeductions = crmDeductions.filter(d => d.date === ds && (d.kind ?? "deduction") === "deduction");
        const dayCRMBonuses = crmDeductions.filter(d => d.date === ds && d.kind === "bonus");
        return (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setSelectedDay(null)}>
            <div className="w-full max-w-xs rounded-2xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                <p className="font-semibold text-slate-900 dark:text-white">{new Date(year, month, dayNum).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
                <button onClick={() => setSelectedDay(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"><X className="h-4 w-4" /></button>
              </div>
              <div className="px-5 py-4 space-y-3 text-sm">
                {dm > 0 && (
                  <DayNoteCard
                    color="amber"
                    title={`Late arrival · +${dm} min${deductFrac > 0 ? ` · ${deductionLabel(deductFrac)} deduction` : ""}`}
                    sub={rec?.checkIn ? `Checked in at ${clock(rec.checkIn.at)}` : undefined}
                    note={rec?.deductionNote}
                    noteKey="deductionNote"
                    dateStr={ds}
                  />
                )}
                {rec?.checkOut && (() => {
                  const em = calcEarlyMinutes(rec.checkOut.at, workSchedule);
                  return em > 0 ? (
                    <DayNoteCard
                      color="blue"
                      title={`Early departure · -${em} min`}
                      sub={`Checked out at ${clock(rec.checkOut.at)}`}
                      note={rec?.earlyNote}
                      noteKey="earlyNote"
                      dateStr={ds}
                    />
                  ) : null;
                })()}
                {dayCRMDeductions.map(d => (
                  <div key={d.id} className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-4 py-3 space-y-1">
                    <p className="font-semibold text-rose-800 dark:text-rose-200">Manager deduction · -{d.deductionDays}d</p>
                    {d.reason && <p className="text-xs text-rose-700 dark:text-rose-300">Note: {d.reason}</p>}
                  </div>
                ))}
                {dayCRMBonuses.map(b => (
                  <div key={b.id} className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-4 py-3 space-y-1">
                    <p className="font-semibold text-emerald-800 dark:text-emerald-200">Bonus · +{b.deductionDays}d</p>
                    {b.reason && <p className="text-xs text-emerald-700 dark:text-emerald-300">Note: {b.reason}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}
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
