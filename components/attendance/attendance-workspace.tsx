"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Lock, LoaderCircle, LogOut, MapPin, ShieldCheck, Unlock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { distanceMetres, getPosition, loadOffice, loadUnlocks, type GeoFailure, type OfficeLocation } from "@/lib/office-location";
import { confirmFieldCheckIn, getTodayFieldVisits, getRemainingExcuseHours, loadRequests, onRequestsChanged, openVisitsForUser, type ExcuseRequest, type VisitRequest } from "@/lib/requests-store";
import { isOwnRecord } from "@/lib/request-owner-migration";
import { fmtLongDate, localDateISO, timeLabel } from "@/lib/format";
import { ATTENDANCE_CHANGED, readAttendanceRecord, writeAttendanceRecord, type DayRecord } from "@/lib/attendance-store";
import { ATTENDANCE_TABS, clockLabel, ownRecord, parseAttendanceTab, withTab, workedLabel, type AttendanceTab, type LocationReading } from "@/lib/attendance-view";
import { calcDelayMinutes, calcEarlyMinutes, deductionForDelay, deductionLabel, formatDayHours, getHolidayName, isDayOff, loadWorkSchedule, shiftEndHHMM, type WorkSchedule } from "@/lib/work-schedule";
import { loadDailyTasks, type DailyTaskType } from "@/lib/crm-store";
import { useIdentity } from "@/components/identity-context";
import { canAccessRoute } from "@/lib/access";
import { hrTabHref } from "@/lib/hr-tabs";
import { CheckoutBlockers } from "./checkout-blockers";
import { LateExcusePopup, type LatePopupState } from "./late-excuse-popup";
import { LocationStatus, useLocationPermission } from "./location-status";
import { MonthView } from "./month-view";
import { BlockedMessage, type Blocked } from "./parts";
import { OfficeCard, TodayCard } from "./today-sidebar";

const REQUIRED_TASKS: DailyTaskType[] = ["ads", "knowledge", "calls", "rotation"];

/** The last office reading on today's record, if any (field and waived stamps carry none). */
function readingFrom(record: DayRecord): LocationReading | null {
  const s = [record.checkOut, record.checkIn].find(x => x && x.kind !== "field" && !x.waived && x.distance !== null && x.distance !== undefined);
  return s ? { at: s.at, accuracy: s.accuracy ?? null, distance: s.distance } : null;
}

export function AttendanceWorkspace() {
  const { employeeId: EMPLOYEE_ID, employeeName: EMPLOYEE_NAME, department: EMPLOYEE_DEPT, employeeRole } = useIdentity();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab = parseAttendanceTab(searchParams.get("tab"));
  const changeTab = (t: string) => router.replace(`${pathname}?${withTab(searchParams.toString(), t as AttendanceTab)}`, { scroll: false });

  // Only people who can open HR get a link to the office settings.
  const canEditOffice = canAccessRoute("/hr", employeeRole);
  const permission = useLocationPermission();
  const [ready, setReady] = useState(false);
  const [office, setOffice] = useState<OfficeLocation>({ name: "", radius: "150" });
  const [rawRecord, setRawRecord] = useState<DayRecord>({});
  const [unlocked, setUnlocked] = useState(false);
  const [busy, setBusy] = useState<"in" | "out" | null>(null);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [lastReading, setLastReading] = useState<LocationReading | null>(null);
  const [openVisits, setOpenVisits] = useState<VisitRequest[]>([]);
  const [fieldVisits, setFieldVisits] = useState<{ checkIn: VisitRequest | null; checkOut: VisitRequest | null }>({ checkIn: null, checkOut: null });
  const [stampMode, setStampMode] = useState<"in" | "out" | null>(null);
  const [workSchedule, setWorkSchedule] = useState<WorkSchedule | null>(null);
  const [latePopup, setLatePopup] = useState<LatePopupState | null>(null);
  const [excuseSubmitted, setExcuseSubmitted] = useState(false);
  const [pendingTasks, setPendingTasks] = useState<DailyTaskType[]>([]);
  const [pendingExcuses, setPendingExcuses] = useState<ExcuseRequest[]>([]);
  const statusHeading = useRef<HTMLHeadingElement>(null);
  const focusStatus = () => statusHeading.current?.focus();

  const requiresCRMTasks = EMPLOYEE_DEPT === "Sales";
  const owner = useMemo(() => ({ employeeId: EMPLOYEE_ID, employeeName: EMPLOYEE_NAME }), [EMPLOYEE_ID, EMPLOYEE_NAME]);
  const record = useMemo(() => ownRecord(rawRecord, EMPLOYEE_ID), [rawRecord, EMPLOYEE_ID]);

  function refreshPendingTasks() {
    if (!requiresCRMTasks) { setPendingTasks([]); return; }
    const todayStr = localDateISO();
    const done = new Set(loadDailyTasks().filter(t => t.employeeId === EMPLOYEE_ID && t.date === todayStr).map(t => t.taskType));
    setPendingTasks(REQUIRED_TASKS.filter(t => !done.has(t)));
  }

  useEffect(() => {
    setOffice(loadOffice());
    setRawRecord(readAttendanceRecord());
    setUnlocked(Boolean(loadUnlocks()[EMPLOYEE_ID]));
    setWorkSchedule(loadWorkSchedule());
    const refresh = () => {
      setOpenVisits(openVisitsForUser(EMPLOYEE_NAME));
      setFieldVisits(getTodayFieldVisits(EMPLOYEE_NAME));
      const today = localDateISO();
      setPendingExcuses(loadRequests().excuses.filter(e => e.date === today && e.status === "pending" && isOwnRecord(e, owner)));
      refreshPendingTasks();
    };
    refresh();
    const unsubscribe = onRequestsChanged(refresh);
    // Re-read today's stamp if a meeting checkout wrote it from outside this component
    const onAttendanceChanged = () => setRawRecord(readAttendanceRecord());
    window.addEventListener(ATTENDANCE_CHANGED, onAttendanceChanged);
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
  const checkoutLocked = openVisits.length > 0 || pendingTasks.length > 0;

  // Today against the schedule: a day off or a holiday has no shift.
  const now = new Date();
  const holiday = workSchedule ? getHolidayName(localDateISO(now), workSchedule) : null;
  const dayOff = workSchedule ? isDayOff(now, workSchedule) : false;
  const dayCfg = workSchedule?.days[now.getDay()];
  const shiftText = holiday ? `Holiday: ${holiday}` : dayOff ? "Day off" : dayCfg ? formatDayHours(dayCfg) : "—";

  async function stamp(kind: "in" | "out", fromField = false) {
    if (kind === "out" && openVisits.length > 0) return; // guard: checkout blocked
    setBlocked(null);
    setBusy(kind);
    setStampMode(null);
    try {
      let distance: number | null = null;
      let accuracy: number | null = null;
      const visit = fromField ? (kind === "in" ? fieldVisits.checkIn : fieldVisits.checkOut) : null;

      if (!fromField && !unlocked) {
        const fix = await getPosition();
        const at = new Date().toISOString();
        // A reading that is less precise than the radius cannot prove presence (Wi-Fi or IP locations can be kilometres off).
        const limit = Math.max(radius, 100);
        if (fix.accuracy > limit) {
          setLastReading({ at, accuracy: fix.accuracy, distance: null });
          setBlocked({ kind: "imprecise", accuracy: fix.accuracy, limit });
          return;
        }
        distance = distanceMetres(fix, { lat: office.lat!, lng: office.lng! });
        accuracy = fix.accuracy;
        setLastReading({ at, accuracy, distance });
        if (distance > radius) {
          setBlocked({ kind: "outside", distance, radius, accuracy: fix.accuracy });
          return;
        }
      }
      const stampedAt = new Date().toISOString();

      // Late arrival / early departure: the person chooses what happens (an excuse or the deduction).
      if (!fromField && !unlocked && workSchedule) {
        const nowDate = new Date(stampedAt);
        const hhmm = `${String(nowDate.getHours()).padStart(2, "0")}:${String(nowDate.getMinutes()).padStart(2, "0")}`;
        const remaining = getRemainingExcuseHours(owner);
        if (kind === "in") {
          const delayMinutes = calcDelayMinutes(stampedAt, workSchedule);
          if (delayMinutes > 0) {
            const rawHours = Math.max(0.5, Math.ceil((delayMinutes / 60) * 2) / 2);
            setLatePopup({ kind: "in", delayMinutes, deductionFrac: deductionForDelay(delayMinutes, workSchedule), excuseReason: "", stampTime: timeLabel(hhmm), rawStampHHMM: hhmm, excuseHours: Math.min(rawHours, remaining, 4) });
            setExcuseSubmitted(false);
          }
        } else {
          const earlyMinutes = calcEarlyMinutes(stampedAt, workSchedule);
          // Skip when the employee has an approved field meeting today (the meeting counts as work).
          const hasMeetingToday = openVisitsForUser(EMPLOYEE_NAME).some(v => v.date === localDateISO(nowDate));
          if (earlyMinutes > 0 && !hasMeetingToday) {
            const rawHours = Math.max(0.5, Math.ceil((earlyMinutes / 60) * 2) / 2);
            setLatePopup({ kind: "out", delayMinutes: earlyMinutes, deductionFrac: deductionForDelay(earlyMinutes, workSchedule), excuseReason: "", stampTime: timeLabel(hhmm), rawStampHHMM: hhmm, scheduledEndTime: shiftEndHHMM(stampedAt, workSchedule), excuseHours: Math.min(rawHours, remaining, 4) });
            setExcuseSubmitted(false);
          }
        }
      }

      const next: DayRecord = {
        ...record,
        [kind === "in" ? "checkIn" : "checkOut"]: {
          at: stampedAt,
          employeeId: EMPLOYEE_ID,
          distance,
          accuracy,
          waived: unlocked,
          kind: fromField ? "field" : "office",
          meetingId: visit?.id,
          meetingZone: visit?.zone,
          projectName: visit?.projectName,
        },
      };
      setRawRecord(next);
      writeAttendanceRecord(next);
      // The pressed button is replaced: keep keyboard and screen-reader users on the new status.
      window.setTimeout(focusStatus, 0);
      if (fromField && visit) confirmFieldCheckIn(visit.id);
    } catch (failure) {
      setBlocked({ kind: failure as GeoFailure });
    } finally {
      setBusy(null);
    }
  }

  function resetToday() {
    writeAttendanceRecord({});
    setRawRecord({});
    setBlocked(null);
  }

  function statusLine(): string {
    if (done) return `Checked out at ${clockLabel(record.checkOut!.at)}. Worked ${workedLabel(record)} today.`;
    if (inside) {
      if (holiday || dayOff) return "Today is a day off; this counts as an extra day.";
      if (!workSchedule) return "";
      const late = calcDelayMinutes(record.checkIn!.at, workSchedule);
      if (late <= 0) return "On time.";
      const frac = deductionForDelay(late, workSchedule);
      return `Late by ${late} min${frac > 0 ? ` · ${deductionLabel(frac)} deduction` : ""}.`;
    }
    if (holiday) return `${holiday}: no shift today. You can still check in if you are working.`;
    if (dayOff) return "Day off: no shift today. You can still check in if you are working.";
    if (!hasOffice) return "Check-in opens once HR sets the office location.";
    return `Your shift today is ${shiftText}.`;
  }

  const failure = blocked && blocked.kind !== "outside" && blocked.kind !== "imprecise" ? blocked.kind : null;
  const reading = lastReading ?? readingFrom(record);
  const checkInLabel = busy === "in" ? "Checking your location…" : "Check in";

  return (
    <div className="space-y-6 pb-8">
      <PageHeader title="Attendance" description={`${fmtLongDate(localDateISO(now))}. Your own record; only you and authorised managers see it.`} />

      <Tabs value={tab} onValueChange={changeTab}>
        <TabsList aria-label="Attendance views" className="mb-4">
          {ATTENDANCE_TABS.map(t => <TabsTrigger key={t.key} value={t.key} className="min-h-11 px-5">{t.label}</TabsTrigger>)}
        </TabsList>

        <TabsContent value="today" className="mt-0 space-y-6">
          {ready && !hasOffice && (
            <div className="flex items-start gap-3 rounded-md border border-amber-200 bg-warning-50 p-4 text-warning-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold">The office location is not set yet</h2>
                <p className="mt-1 text-pretty text-sm">
                  {canEditOffice ? "Check-in needs the office pin. Set it once in HR › Office & Schedule." : "Check-in needs the office pin. HR sets it once in HR › Office & Schedule; ask them to add it."}
                </p>
                {canEditOffice && <Button asChild className="mt-3"><Link href={hrTabHref("office-schedule")}><MapPin className="h-4 w-4" />Open Office &amp; Schedule</Link></Button>}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <section aria-labelledby="today-status" className="min-w-0 rounded-md border bg-surface-card p-5 shadow-sm sm:p-6">
              {!ready ? (
                <div className="space-y-3"><Skeleton className="h-6 w-32" /><Skeleton className="h-8 w-56" /><Skeleton className="h-11 w-full sm:w-40" /></div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill status={done ? "Checked out" : inside ? "Checked in" : "Not checked in"} tone={done ? "neutral" : inside ? "success" : "info"} />
                    {(holiday || dayOff) && <Badge>{holiday ? "Holiday" : "Day off"}</Badge>}
                    {unlocked && <Badge tone="warning"><Unlock className="mr-1 h-3 w-3" aria-hidden />Location check waived by admin</Badge>}
                  </div>
                  <h2 id="today-status" ref={statusHeading} tabIndex={-1} className="mt-4 focus:outline-none text-2xl font-semibold tracking-[-0.02em] text-primary sm:text-3xl">
                    {done ? "Done for today" : inside ? `Checked in at ${clockLabel(record.checkIn!.at)}` : "Not checked in yet"}
                  </h2>
                  <p className="mt-1.5 text-pretty text-sm text-secondary">{statusLine()}</p>

                  <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    {!inside && !done && (fieldVisits.checkIn && stampMode === "in" ? (
                      <>
                        <Button size="lg" className="w-full sm:w-auto" onClick={() => stamp("in", false)} disabled={busy !== null || !hasOffice}>
                          {busy === "in" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Check in at the office
                        </Button>
                        <Button size="lg" variant="outline" className="w-full sm:w-auto" onClick={() => stamp("in", true)} disabled={busy !== null}>
                          <MapPin className="h-4 w-4" />Check in at {fieldVisits.checkIn.zone}
                        </Button>
                        <Button size="lg" variant="ghost" className="w-full sm:w-auto" onClick={() => setStampMode(null)}>Cancel</Button>
                      </>
                    ) : (
                      <Button size="lg" className="w-full sm:w-auto sm:min-w-40" onClick={() => (fieldVisits.checkIn ? setStampMode("in") : stamp("in"))} disabled={busy !== null || (!hasOffice && !fieldVisits.checkIn)}>
                        {busy === "in" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{checkInLabel}
                      </Button>
                    ))}
                    {inside && (fieldVisits.checkOut && stampMode === "out" ? (
                      <>
                        <Button size="lg" className="w-full sm:w-auto" onClick={() => stamp("out", false)} disabled={busy !== null || checkoutLocked}>
                          {busy === "out" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}Check out at the office
                        </Button>
                        <Button size="lg" variant="outline" className="w-full sm:w-auto" onClick={() => stamp("out", true)} disabled={busy !== null || checkoutLocked}>
                          <MapPin className="h-4 w-4" />Check out at {fieldVisits.checkOut.zone}
                        </Button>
                        <Button size="lg" variant="ghost" className="w-full sm:w-auto" onClick={() => setStampMode(null)}>Cancel</Button>
                      </>
                    ) : (
                      <Button size="lg" variant={checkoutLocked ? "outline" : "default"} className="w-full sm:w-auto sm:min-w-40" onClick={() => (fieldVisits.checkOut ? setStampMode("out") : stamp("out"))} disabled={busy !== null || checkoutLocked}>
                        {checkoutLocked ? <Lock className="h-4 w-4" /> : busy === "out" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
                        {pendingTasks.length > 0 ? "Finish daily tasks first" : openVisits.length > 0 ? "Close meetings first" : busy === "out" ? "Checking your location…" : "Check out"}
                      </Button>
                    ))}
                  </div>

                  <div className="mt-5 space-y-3">
                    {!done && !unlocked && hasOffice && <LocationStatus permission={permission} busy={busy !== null} failure={failure} reading={reading} />}
                    {blocked && <BlockedMessage blocked={blocked} />}
                    {inside && <CheckoutBlockers pendingTasks={pendingTasks} openVisits={openVisits} />}
                  </div>

                  <p className="mt-6 flex items-start gap-2 text-xs text-muted"><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />Location is read once, only when you tap, and never tracked in between. Records are saved in this browser only (demo).</p>
                </>
              )}
            </section>

            <aside className="min-w-0 space-y-4">
              {ready ? (
                <>
                  <TodayCard employeeId={EMPLOYEE_ID} record={record} workSchedule={workSchedule} shiftText={shiftText} pendingExcuses={pendingExcuses} onReset={resetToday} />
                  <OfficeCard office={office} hasOffice={hasOffice} radius={radius} canEditOffice={canEditOffice} />
                </>
              ) : (
                <Section title="Today"><Skeleton className="h-32 w-full" /></Section>
              )}
            </aside>
          </div>
        </TabsContent>

        <TabsContent value="month" className="mt-0">
          {ready && workSchedule ? <MonthView employeeId={EMPLOYEE_ID} workSchedule={workSchedule} /> : <Skeleton className="h-96 w-full" />}
        </TabsContent>
      </Tabs>

      {latePopup && (
        <LateExcusePopup popup={latePopup} setPopup={setLatePopup} submitted={excuseSubmitted} onSubmitted={() => setExcuseSubmitted(true)} owner={owner} returnFocusTo={focusStatus} />
      )}
    </div>
  );
}
