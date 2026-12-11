"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Lock, LoaderCircle, LogOut, MapPin, ShieldCheck, Unlock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { distanceMetres, getPosition, loadOffice, loadUnlocks, type GeoFailure, type OfficeLocation } from "@/lib/office-location";
import { confirmFieldCheckIn, getTodayFieldVisits, getRemainingExcuseHours, onRequestsChanged, openVisitsForUser, type VisitRequest } from "@/lib/requests-store";
import { localDateISO, timeLabel } from "@/lib/format";
import { ATTENDANCE_CHANGED, loadMonthRecords, readAttendanceRecord, writeAttendanceRecord, type DayRecord } from "@/lib/attendance-store";
import { clockLabel as clock, workedLabel } from "@/lib/attendance-view";
import { calcDelayMinutes, calcEarlyMinutes, deductionForDelay, deductionLabel, loadWorkSchedule, shiftEndHHMM, type WorkSchedule } from "@/lib/work-schedule";
import { deductionsForEmployeeInMonth, loadDailyTasks, type DailyTaskType } from "@/lib/crm-store";
import { useIdentity } from "@/components/identity-context";
import { canAccessRoute } from "@/lib/access";
import { hrTabHref } from "@/lib/hr-tabs";
import { CheckoutBlockers } from "./checkout-blockers";
import { LateExcusePopup, type LatePopupState } from "./late-excuse-popup";
import { MonthView } from "./month-view";
import { BlockedMessage, type Blocked } from "./parts";
import { OfficeCard, TodayCard } from "./today-sidebar";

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
  const [latePopup, setLatePopup] = useState<LatePopupState | null>(null);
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

  const worked = () => workedLabel(record);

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

          {inside && <CheckoutBlockers pendingTasks={pendingTasks} openVisits={openVisits} />}

          {blocked && <BlockedMessage blocked={blocked} />}

          <p className="mt-8 flex items-center gap-2 text-xs text-slate-400"><ShieldCheck className="h-4 w-4" />Only you and authorised managers see your record. Saved in this browser only (demo).</p>
        </section>

        <aside className="space-y-4">
          <TodayCard employeeId={EMPLOYEE_ID} record={record} workSchedule={workSchedule} onReset={resetToday} />
          <OfficeCard office={office} hasOffice={hasOffice} radius={radius} showSchedule={Boolean(workSchedule)} canEditOffice={canEditOffice} />
        </aside>
      </div>
        </>
      )}

      {tab === "month" && ready && workSchedule && (
        <MonthView monthRecords={monthRecords} workSchedule={workSchedule} crmDeductions={deductionsForEmployeeInMonth(EMPLOYEE_ID, new Date().getFullYear(), new Date().getMonth())} />
      )}

      {latePopup && (
        <LateExcusePopup
          popup={latePopup}
          setPopup={setLatePopup}
          submitted={excuseSubmitted}
          onSubmitted={() => setExcuseSubmitted(true)}
          owner={{ employeeId: EMPLOYEE_ID, employeeName: EMPLOYEE_NAME }}
        />
      )}
    </div>
  );
}
