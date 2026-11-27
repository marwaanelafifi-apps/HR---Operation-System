"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CalendarDays, Check, CheckCircle2, Clock3, ExternalLink, Hash, Link2, LoaderCircle, Lock, MapPin, Phone, Plus, StickyNote, User, X } from "lucide-react";

function WAIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
    </svg>
  );
}
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { closeVisit, loadRequests, onRequestsChanged, requestCancellation, requestReschedule, startMeeting, updateLiveLocation, type VisitRequest } from "@/lib/requests-store";
import { readAttendanceRecord, recordMeetingCheckOut, writeAttendanceRecord } from "@/lib/attendance-store";
import { postLiveLocation } from "@/lib/live-location";
import { OutsideMeetingForm } from "@/components/outside-meeting-form";

const ME = "Ahmed Khalil"; // demo user

type Tab = "upcoming" | "pending" | "all";
type StatusFilter = "all" | "needs_closure" | "approved" | "closed" | "declined" | "pending";

function todayISO() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
function parseDateTime(date: string, time: string) { return new Date(`${date}T${time || "00:00"}`); }
function friendlyDate(iso: string) {
  const d = new Date(`${iso}T00:00`);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return d.toLocaleDateString("en", { month: "short", day: "numeric", year: diff < -180 || diff > 180 ? "numeric" : undefined });
}
function timeLabel(t: string) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

// A visit is "needs closure" when it's approved, dated today or earlier, and not yet closed.
function needsClosure(v: VisitRequest) {
  return v.status === "approved" && v.date <= todayISO() && !v.closed;
}

// Can Start = approved, today, not closed, not yet started, within 30 min window before scheduled time.
function canStart(v: VisitRequest): boolean {
  if (v.status !== "approved" || v.date !== todayISO() || v.closed || v.startedAt) return false;
  const now = Date.now();
  const scheduled = parseDateTime(v.date, v.time).getTime();
  const windowStart = scheduled - 60 * 60 * 1000;
  return now >= windowStart;
}

function isLive(v: VisitRequest): boolean {
  return Boolean(v.startedAt && !v.closed);
}

export function MeetingsWorkspace() {
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [tab, setTab] = useState<Tab>("upcoming");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [detailsFor, setDetailsFor] = useState<VisitRequest | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [gpsLost, setGpsLost] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelErr, setCancelErr] = useState<string | null>(null);
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [reschedDate, setReschedDate] = useState("");
  const [reschedTime, setReschedTime] = useState("");
  const [reschedReason, setReschedReason] = useState("");
  const [reschedErr, setReschedErr] = useState<string | null>(null);
  // watchId per meeting id
  const watchRefs = useRef<Record<string, number>>({});

  useEffect(() => {
    const refresh = () => setVisits(loadRequests().visits.filter(v => v.employeeName === ME));
    refresh();
    return onRequestsChanged(refresh);
  }, []);

  // Begin live GPS tracking for a meeting; dedupes so one watch per meeting.
  function beginWatch(visitId: string) {
    if (!navigator.geolocation || watchRefs.current[visitId] !== undefined) return;
    const push = (pos: GeolocationPosition) => {
      setGpsLost(false);
      updateLiveLocation(visitId, pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
      void postLiveLocation(visitId, pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
    };
    const watchId = navigator.geolocation.watchPosition(
      push,
      err => { if (err.code === err.PERMISSION_DENIED || err.code === err.POSITION_UNAVAILABLE) setGpsLost(true); },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    // Periodic fallback: some browsers throttle watchPosition; poll every 10s to keep relay fresh
    const intervalId = window.setInterval(() => {
      navigator.geolocation.getCurrentPosition(push, () => {}, { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 });
    }, 10000);
    watchRefs.current[visitId] = watchId;
    (watchRefs.current as Record<string, unknown>)[`${visitId}_interval`] = intervalId;
  }

  // On mount / when visits load, resume tracking any meeting already started (survives page reloads).
  useEffect(() => {
    visits.filter(v => v.startedAt && !v.closed).forEach(v => beginWatch(v.id));
  }, [visits]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stop all watches + intervals on unmount
  useEffect(() => {
    return () => {
      const refs = watchRefs.current as Record<string, unknown>;
      Object.entries(refs).forEach(([key, val]) => {
        if (key.endsWith("_interval")) window.clearInterval(val as number);
        else navigator.geolocation?.clearWatch(val as number);
      });
    };
  }, []);

  const hasLiveMeeting = visits.some(v => v.startedAt && !v.closed);

  async function handleStart(v: VisitRequest) {
    if (!navigator.geolocation) { startMeeting(v.id); beginWatch(v.id); return; }

    // Capture GPS at meeting start
    let startLoc: { lat: number; lng: number; accuracy?: number } | undefined;
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000 })
      );
      startLoc = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
    } catch { /* GPS unavailable */ }

    startMeeting(v.id, startLoc);

    // If the employee hasn't checked in yet, record a field check-in from the meeting location
    const todayRecord = readAttendanceRecord();
    if (!todayRecord.checkIn) {
      try {
        const pos = startLoc
          ? { coords: { latitude: startLoc.lat, longitude: startLoc.lng, accuracy: startLoc.accuracy } } as GeolocationPosition
          : await new Promise<GeolocationPosition>((resolve, reject) =>
              navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000 })
            );
        writeAttendanceRecord({
          ...todayRecord,
          checkIn: {
            at: new Date().toISOString(),
            distance: null,
            accuracy: pos.coords.accuracy,
            waived: false,
            kind: "field",
            meetingId: v.id,
            meetingZone: v.zone,
            projectName: v.projectName,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          },
        });
      } catch {
        // GPS unavailable — record field check-in without coordinates
        writeAttendanceRecord({
          ...todayRecord,
          checkIn: {
            at: new Date().toISOString(),
            distance: null,
            accuracy: null,
            waived: true,
            kind: "field",
            meetingId: v.id,
            meetingZone: v.zone,
            projectName: v.projectName,
          },
        });
      }
    }

    beginWatch(v.id);
  }

  function stopWatch(visitId: string) {
    const wid = watchRefs.current[visitId];
    if (wid !== undefined) {
      navigator.geolocation?.clearWatch(wid);
      delete watchRefs.current[visitId];
    }
  }

  // Keep the modal's visit in sync with store updates (so after closing, UI updates)
  useEffect(() => {
    if (!detailsFor) return;
    const fresh = visits.find(v => v.id === detailsFor.id);
    if (fresh && fresh !== detailsFor) setDetailsFor(fresh);
  }, [visits, detailsFor]);

  const { upcoming, pending, all, counts, openClosures } = useMemo(() => {
    const today = todayISO();
    const sorted = [...visits].sort((a, b) => parseDateTime(a.date, a.time).getTime() - parseDateTime(b.date, b.time).getTime());
    // Upcoming = approved + today or future, not closed
    const upcoming = sorted.filter(v => v.status === "approved" && v.date >= today && !v.closed);
    const pending = sorted.filter(v => v.status === "pending");
    // All = every record, newest first
    const all = [...sorted].reverse();
    const openClosures = visits.filter(needsClosure);
    return { upcoming, pending, all, counts: { upcoming: upcoming.length, pending: pending.length, all: all.length }, openClosures };
  }, [visits]);

  const allFiltered = useMemo(() => {
    if (statusFilter === "all") return all;
    if (statusFilter === "needs_closure") return all.filter(v => needsClosure(v));
    if (statusFilter === "approved") return all.filter(v => v.status === "approved" && !needsClosure(v) && !v.closed);
    if (statusFilter === "closed") return all.filter(v => v.closed);
    if (statusFilter === "declined") return all.filter(v => v.status === "rejected");
    if (statusFilter === "pending") return all.filter(v => v.status === "pending");
    return all;
  }, [all, statusFilter]);

  const statusCounts = useMemo(() => ({
    needs_closure: all.filter(v => needsClosure(v)).length,
    approved: all.filter(v => v.status === "approved" && !needsClosure(v) && !v.closed).length,
    closed: all.filter(v => v.closed).length,
    declined: all.filter(v => v.status === "rejected").length,
    pending: all.filter(v => v.status === "pending").length,
  }), [all]);

  const list = tab === "upcoming" ? upcoming : tab === "pending" ? pending : allFiltered;

  return (
    <div className="pb-8">
      {/* GPS-lost blocking overlay — location must stay on during a live meeting */}
      {hasLiveMeeting && gpsLost && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm">
          <div className="max-w-md rounded-3xl border-2 border-rose-500 bg-white p-7 text-center shadow-2xl dark:bg-slate-900">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-rose-100 dark:bg-rose-950/40">
              <MapPin className="h-8 w-8 text-rose-600" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-rose-700 dark:text-rose-400">Location required</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
              Your location sharing is <strong>turned off</strong>, but you have a meeting in progress.
              You must keep location on until you close the meeting. Re-enable GPS / location permission
              now — tracking resumes automatically.
            </p>
            <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
              Turning off location during a meeting is logged and may lead to a deduction.
            </p>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0B4F4B] dark:text-[#8FD4C6]">Sales</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white sm:text-4xl">Meetings</h1>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">
            Submit client meeting requests, track approvals, and close every meeting with its outcome.
          </p>
        </div>
        <Button onClick={() => setShowForm(true)} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]">
          <Plus className="h-4 w-4" />New Client Meeting
        </Button>
      </header>

      {/* Closure reminder */}
      {openClosures.length > 0 && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 dark:border-amber-900/60 dark:bg-amber-950/20">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              {openClosures.length} meeting{openClosures.length === 1 ? "" : "s"} waiting to be closed
            </p>
            <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
              You must add outcome notes for every past meeting <strong>before today&apos;s checkout</strong>. Open each one below to close it.
            </p>
          </div>
        </div>
      )}

      {/* Stats */}
      <section className="mb-6 grid gap-3 sm:grid-cols-3">
        <Metric label="Upcoming" value={String(counts.upcoming)} detail="Today &amp; future — ready to go" tone="emerald" />
        <Metric label="Awaiting approval" value={String(counts.pending)} detail={counts.pending === 0 ? "Nothing to review" : "CEO / GM to approve"} tone="amber" />
        <Metric label="All meetings" value={String(counts.all)} detail="Full history with filters" tone="slate" />
      </section>

      {/* Tabs */}
      <div role="tablist" aria-label="Filter meetings" className="mb-4 flex w-full gap-1 overflow-x-auto rounded-2xl border border-[#DCE9E6] bg-white p-1 dark:border-slate-800 dark:bg-slate-900 sm:w-fit">
        <TabButton label="Upcoming" count={counts.upcoming} active={tab === "upcoming"} onClick={() => setTab("upcoming")} />
        <TabButton label="Pending" count={counts.pending} active={tab === "pending"} onClick={() => setTab("pending")} />
        <TabButton label="All" count={counts.all} active={tab === "all"} onClick={() => setTab("all")} />
      </div>

      {/* Status filter chips — only shown on All tab */}
      {tab === "all" && (
        <div className="mb-4 flex flex-wrap gap-2">
          {([
            ["all", "All", counts.all, "slate"],
            ["needs_closure", "Needs Closure", statusCounts.needs_closure, "amber"],
            ["approved", "Approved", statusCounts.approved, "emerald"],
            ["closed", "Closed", statusCounts.closed, "info"],
            ["declined", "Declined", statusCounts.declined, "danger"],
            ["pending", "Pending", statusCounts.pending, "warning"],
          ] as [StatusFilter, string, number, string][]).map(([key, label, cnt]) => (
            <button
              key={key}
              onClick={() => setStatusFilter(key)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${statusFilter === key ? "border-[#0B4F4B] bg-[#0B4F4B] text-white" : "border-[#DCE9E6] bg-white text-slate-600 hover:border-[#0B4F4B] hover:text-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"}`}
            >
              {label}
              <span className={`rounded-full px-1.5 text-[10px] font-bold ${statusFilter === key ? "bg-white/20" : "bg-[#E8F3F1] text-[#0B4F4B] dark:bg-slate-800 dark:text-[#8FD4C6]"}`}>{cnt}</span>
            </button>
          ))}
        </div>
      )}

      {/* Table view */}
      {list.length === 0 ? (
        <EmptyState tab={tab} onNew={() => setShowForm(true)} />
      ) : (
        <div className="overflow-hidden rounded-3xl border border-[#DCE9E6] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-[#F5F8F7] text-left dark:bg-slate-800/60">
                <tr>
                  <Th>Date / Time</Th>
                  <Th>Project</Th>
                  <Th>Client</Th>
                  <Th>Zone</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
                {list.map(v => (
                  <tr key={v.id} className="transition hover:bg-[#F5F8F7]/60 dark:hover:bg-slate-800/40">
                    <Td>
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">{friendlyDate(v.date)}</p>
                        <p className="text-xs text-slate-500">{timeLabel(v.time)}</p>
                      </div>
                    </Td>
                    <Td>
                      <p className="font-semibold text-slate-900 dark:text-white">{v.projectName}</p>
                      {v.closed && <p className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="h-3 w-3" />Closed</p>}
                    </Td>
                    <Td>
                      <p className="text-slate-900 dark:text-slate-100">{v.clientName}</p>
                      {v.clientNumber && (
                        <div className="mt-0.5 flex items-center gap-1" onClick={e => e.stopPropagation()}>
                          <span className="text-xs text-slate-500">{v.clientNumber}</span>
                          <a href={`tel:${v.clientNumber}`}
                            className="grid h-5 w-5 place-items-center rounded-full bg-[#E8F3F1] text-[#0B4F4B] transition hover:bg-[#DCE9E6] dark:bg-[#133E3C] dark:text-[#8FD4C6]">
                            <Phone className="h-2.5 w-2.5" />
                          </a>
                          <a href={`https://wa.me/${v.clientNumber.replace(/\D/g,"")}`} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}
                            className="grid h-5 w-5 place-items-center rounded-full bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400">
                            <WAIcon />
                          </a>
                        </div>
                      )}
                    </Td>
                    <Td className="text-slate-700 dark:text-slate-300">{v.zone}</Td>
                    <Td><StatusCell v={v} /></Td>
                    <Td className="text-right">
                      {reschedulingId === v.id ? (
                        <div className="flex min-w-[240px] flex-col gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-left dark:border-blue-900 dark:bg-blue-950/40">
                          <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">New date &amp; time <span className="text-blue-500">*</span></p>
                          <div className="flex gap-2">
                            <input type="date" value={reschedDate} onChange={e => { setReschedDate(e.target.value); setReschedErr(null); }}
                              min={new Date().toISOString().slice(0, 10)}
                              className="flex-1 rounded-lg border border-blue-200 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-blue-400 focus:outline-none dark:border-blue-800 dark:bg-slate-900 dark:text-slate-100" />
                            <input type="time" value={reschedTime} onChange={e => { setReschedTime(e.target.value); setReschedErr(null); }}
                              className="w-24 rounded-lg border border-blue-200 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-blue-400 focus:outline-none dark:border-blue-800 dark:bg-slate-900 dark:text-slate-100" />
                          </div>
                          <textarea value={reschedReason} onChange={e => { setReschedReason(e.target.value); setReschedErr(null); }}
                            rows={2} placeholder="Reason for rescheduling…"
                            className="w-full resize-none rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none dark:border-blue-800 dark:bg-slate-900 dark:text-slate-100" />
                          {reschedErr && <p className="text-[11px] text-red-600">{reschedErr}</p>}
                          <div className="flex gap-1.5">
                            <Button variant="outline" className="flex-1 py-1 text-xs" onClick={() => { setReschedulingId(null); setReschedDate(""); setReschedTime(""); setReschedReason(""); setReschedErr(null); }}>Back</Button>
                            <Button className="flex-1 bg-blue-600 py-1 text-xs text-white hover:bg-blue-700" onClick={() => {
                              if (!reschedDate || !reschedTime) { setReschedErr("Please select a date and time."); return; }
                              if (reschedReason.trim().length < 5) { setReschedErr("Please enter a reason (min 5 chars)."); return; }
                              requestReschedule(v.id, reschedDate, reschedTime, reschedReason);
                              setReschedulingId(null); setReschedDate(""); setReschedTime(""); setReschedReason(""); setReschedErr(null);
                            }}>Submit for approval</Button>
                          </div>
                        </div>
                      ) : cancellingId === v.id ? (
                        <div className="flex min-w-[220px] flex-col gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-left dark:border-rose-900 dark:bg-rose-950/40">
                          <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">Reason for cancellation <span className="text-rose-500">*</span></p>
                          <textarea
                            value={cancelReason}
                            onChange={e => { setCancelReason(e.target.value); setCancelErr(null); }}
                            rows={2}
                            placeholder="Explain why you can't attend…"
                            className="w-full resize-none rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none dark:border-rose-800 dark:bg-slate-900 dark:text-slate-100"
                          />
                          {cancelErr && <p className="text-[11px] text-rose-600">{cancelErr}</p>}
                          <div className="flex gap-1.5">
                            <Button variant="outline" className="flex-1 py-1 text-xs" onClick={() => { setCancellingId(null); setCancelReason(""); setCancelErr(null); }}>Back</Button>
                            <Button className="flex-1 bg-rose-600 py-1 text-xs text-white hover:bg-rose-700" onClick={() => {
                              if (cancelReason.trim().length < 10) { setCancelErr("Please enter at least 10 characters."); return; }
                              requestCancellation(v.id, cancelReason);
                              setCancellingId(null); setCancelReason(""); setCancelErr(null);
                            }}>Submit for approval</Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {canStart(v) && !v.startedAt && (
                            <Button onClick={() => handleStart(v)} className="bg-emerald-600 px-3 py-1.5 text-xs text-white hover:bg-emerald-700">
                              Start
                            </Button>
                          )}
                          {/* Close only available after meeting has been started */}
                          {needsClosure(v) && v.startedAt && (
                            <Button onClick={() => setDetailsFor(v)} className="bg-amber-500 px-3 py-1.5 text-xs text-white hover:bg-amber-600">
                              Close
                            </Button>
                          )}
                          {/* Reschedule + Cancel available for approved meetings not yet started */}
                          {v.status === "approved" && !v.startedAt && !v.closed && (
                            <>
                              <Button
                                variant="outline"
                                onClick={() => { setReschedulingId(v.id); setReschedDate(v.date); setReschedTime(v.time || ""); setReschedReason(""); setReschedErr(null); }}
                                className="px-3 py-1.5 text-xs text-blue-600 border-blue-200 hover:bg-blue-50 hover:border-blue-400 dark:text-blue-400 dark:border-blue-900 dark:hover:bg-blue-950/40"
                              >
                                Reschedule
                              </Button>
                              <Button
                                variant="outline"
                                onClick={() => { setCancellingId(v.id); setCancelReason(""); setCancelErr(null); }}
                                className="px-3 py-1.5 text-xs text-rose-600 border-rose-200 hover:bg-rose-50 hover:border-rose-400 dark:text-rose-400 dark:border-rose-900 dark:hover:bg-rose-950/40"
                              >
                                Cancel
                              </Button>
                            </>
                          )}
                          <Button variant="outline" onClick={() => setDetailsFor(v)} className="px-3 py-1.5 text-xs">
                            View
                          </Button>
                        </div>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {detailsFor && <DetailsDialog visit={detailsFor} onClose={() => setDetailsFor(null)} onStopWatch={stopWatch} />}
      {showForm && <FormDialog onClose={() => setShowForm(false)} />}
    </div>
  );
}

// ─── Table cell helpers ───────────────────────────────────────────────────────

function Th({ children, className }: { children: React.ReactNode; className?: string }) {
  return <th className={`px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 ${className ?? ""}`}>{children}</th>;
}
function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={`px-5 py-4 align-top ${className ?? ""}`}>{children}</td>;
}

function LiveDuration({ startedAt }: { startedAt: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  const mins = Math.floor((now - new Date(startedAt).getTime()) / 60000);
  const label = mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
  return <span className="mt-1 block text-xs font-semibold text-emerald-600 dark:text-emerald-400">⏱ {label}</span>;
}

function StatusCell({ v }: { v: VisitRequest }) {
  const badge = (() => {
    if (v.closed) return <Badge tone="info">Closed</Badge>;
    if (v.status === "cancellation_pending") return <Badge tone="warning">Cancel pending approval</Badge>;
    if (v.status === "cancelled") return <Badge tone="danger">Cancelled</Badge>;
    if (v.status === "reschedule_pending") return <Badge tone="warning">Reschedule pending</Badge>;
    if (v.status === "approved" && needsClosure(v)) return <Badge tone="warning">Needs closure</Badge>;
    if (v.status === "approved") return <Badge tone="success">Approved</Badge>;
    if (v.status === "pending") return <Badge tone="warning">Pending</Badge>;
    return <Badge tone="danger">Declined</Badge>;
  })();

  return (
    <div>
      {badge}
      {v.startedAt && !v.closed && <LiveDuration startedAt={v.startedAt} />}
    </div>
  );
}

function StatusBadge({ status, closed }: { status: string; closed?: boolean }) {
  if (closed) return <Badge tone="info">Closed</Badge>;
  const map: Record<string, { tone: "warning" | "success" | "danger"; label: string }> = {
    pending: { tone: "warning", label: "Pending" },
    approved: { tone: "success", label: "Approved" },
    rejected: { tone: "danger", label: "Declined" },
    cancellation_pending: { tone: "warning", label: "Cancel pending" },
    cancelled: { tone: "danger", label: "Cancelled" },
    reschedule_pending: { tone: "warning", label: "Reschedule pending" },
  };
  const entry = map[status] ?? { tone: "warning" as const, label: status };
  return <Badge tone={entry.tone}>{entry.label}</Badge>;
}

function TabButton({ label, count, active, onClick }: { label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition sm:flex-initial ${active ? "bg-[#0B4F4B] text-white" : "text-slate-500 hover:text-[#0B4F4B] dark:text-slate-400"}`}
    >
      {label}
      <span className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold ${active ? "bg-white/20 text-white" : "bg-[#E8F3F1] text-[#0B4F4B] dark:bg-slate-800 dark:text-[#8FD4C6]"}`}>{count}</span>
    </button>
  );
}

function EmptyState({ tab, onNew }: { tab: Tab; onNew: () => void }) {
  const copy = {
    upcoming: { title: "No upcoming meetings", body: "Approved client meetings for today and future dates will show up here." },
    pending: { title: "No pending requests", body: "Submitted meeting requests awaiting approval will appear here." },
    all: { title: "No meetings yet", body: "All your meeting records — approved, closed, and declined — appear here." },
  }[tab];
  return (
    <div className="rounded-3xl border border-dashed border-[#DCE9E6] bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#E8F3F1] dark:bg-[#133E3C]">
        <CalendarDays className="h-7 w-7 text-[#0B4F4B] dark:text-[#8FD4C6]" />
      </div>
      <h3 className="mt-4 text-lg font-semibold text-slate-950 dark:text-white">{copy.title}</h3>
      <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">{copy.body}</p>
      <Button onClick={onNew} className="mt-5 bg-[#0B4F4B] text-white hover:bg-[#063C39]">
        <Plus className="h-4 w-4" />Request a client meeting
      </Button>
    </div>
  );
}

// ─── Details / close dialog ───────────────────────────────────────────────────

type CloseMode = "none" | "choose" | "office" | "field";

export function DetailsDialog({ visit, onClose, onStopWatch }: { visit: VisitRequest; onClose: () => void; onStopWatch?: (id: string) => void }) {
  const [closeMode, setCloseMode] = useState<CloseMode>("none");
  const [outcome, setOutcome] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [fieldBusy, setFieldBusy] = useState(false);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [onClose]);

  const submitClose = async () => {
    if (outcome.trim().length < 10) { setErr("Outcome notes must be at least 10 characters."); return; }

    let closeLoc: { lat: number; lng: number; accuracy?: number } | undefined;

    if (closeMode === "field") {
      setFieldBusy(true);
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000 })
        );
        closeLoc = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        recordMeetingCheckOut(visit.id, visit.zone, visit.projectName, pos.coords.latitude, pos.coords.longitude);
      } catch {
        recordMeetingCheckOut(visit.id, visit.zone, visit.projectName);
      } finally {
        setFieldBusy(false);
      }
    } else if (navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000 })
        );
        closeLoc = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
      } catch { /* GPS unavailable */ }
    }

    onStopWatch?.(visit.id);
    closeVisit(visit.id, outcome, closeMode === "field" ? "field" : "office", closeLoc);
    setCloseMode("none");
    setOutcome("");
    setErr(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-slate-900">

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#DCE9E6] px-6 py-5 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <StatusBadge status={visit.status} closed={visit.closed} />
              <span className="text-xs text-slate-400">#{visit.id.replace("omr-", "")}</span>
            </div>
            <h2 className="mt-2 truncate text-xl font-semibold tracking-tight text-slate-950 dark:text-white">{visit.projectName}</h2>
            <p className="mt-0.5 text-sm text-slate-500">{friendlyDate(visit.date)} · {timeLabel(visit.time)}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {needsClosure(visit) && visit.startedAt && closeMode === "none" && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900/60 dark:bg-amber-950/20">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="flex-1 text-xs leading-5 text-amber-800 dark:text-amber-200">
                This meeting hasn&apos;t been closed yet. <strong>Outcome notes are required before today&apos;s checkout.</strong>
              </div>
            </div>
          )}
          {needsClosure(visit) && !visit.startedAt && closeMode === "none" && (
            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/40">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div className="flex-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                Meeting hasn&apos;t started yet. <strong>Tap Start before you can close it.</strong>
              </div>
            </div>
          )}

          <DetailGroup title="Client">
            <DetailRow icon={<User className="h-4 w-4" />} label="Name" value={visit.clientName} />
            <div className="flex items-start gap-3 text-sm">
              <span className="mt-0.5 text-slate-400"><Phone className="h-4 w-4" /></span>
              <span className="w-24 shrink-0 text-slate-500">Number</span>
              <div className="flex flex-1 items-center gap-2">
                <span className="font-medium text-slate-900 dark:text-slate-100">{visit.clientNumber}</span>
                {visit.clientNumber && (
                  <>
                    <a href={`tel:${visit.clientNumber}`}
                      className="grid h-7 w-7 place-items-center rounded-full bg-[#E8F3F1] text-[#0B4F4B] transition hover:bg-[#DCE9E6] dark:bg-[#133E3C] dark:text-[#8FD4C6]">
                      <Phone className="h-3.5 w-3.5" />
                    </a>
                    <a href={`https://wa.me/${visit.clientNumber.replace(/\D/g,"")}`} target="_blank" rel="noreferrer"
                      className="grid h-7 w-7 place-items-center rounded-full bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400">
                      <WAIcon />
                    </a>
                  </>
                )}
              </div>
            </div>
          </DetailGroup>

          <DetailGroup title="Location">
            <DetailRow icon={<Hash className="h-4 w-4" />} label="Zone" value={visit.zone} />
            <div className="flex items-start gap-3 text-sm">
              <span className="mt-0.5 text-slate-400"><Link2 className="h-4 w-4" /></span>
              <span className="w-24 shrink-0 text-slate-500">Maps link</span>
              {visit.meetingLocation ? (
                <a href={visit.meetingLocation} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 font-medium text-[#0B4F4B] hover:underline dark:text-[#8FD4C6]">
                  Open in Maps <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <span className="font-medium text-slate-400">—</span>
              )}
            </div>
          </DetailGroup>

          <DetailGroup title="Schedule">
            <DetailRow icon={<CalendarDays className="h-4 w-4" />} label="Date" value={visit.date} />
            <DetailRow icon={<Clock3 className="h-4 w-4" />} label="Time" value={timeLabel(visit.time)} />
            <DetailRow icon={<Clock3 className="h-4 w-4" />} label="Submitted" value={visit.submittedAt} />
            {visit.decidedAt && <DetailRow icon={<Clock3 className="h-4 w-4" />} label={visit.status === "approved" ? "Approved" : "Decided"} value={visit.decidedAt} />}
            {visit.closedAt && <DetailRow icon={<CheckCircle2 className="h-4 w-4" />} label="Closed" value={visit.closedAt} />}
          </DetailGroup>

          {visit.notes && (
            <DetailGroup title="Request notes">
              <div className="flex items-start gap-3 rounded-xl bg-[#F5F8F7] px-4 py-3 text-sm dark:bg-slate-800">
                <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <p className="leading-6 text-slate-700 dark:text-slate-200">{visit.notes}</p>
              </div>
            </DetailGroup>
          )}

          {visit.decisionNote && (
            <DetailGroup title="Decision note">
              <div className="rounded-xl bg-[#F5F8F7] px-4 py-3 text-sm dark:bg-slate-800">
                <p className="text-slate-700 dark:text-slate-200">{visit.decisionNote}</p>
              </div>
            </DetailGroup>
          )}

          {visit.outcomeNotes && (
            <DetailGroup title="Outcome">
              <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm dark:bg-emerald-950/20">
                <p className="text-slate-700 dark:text-slate-200">{visit.outcomeNotes}</p>
              </div>
            </DetailGroup>
          )}

          {/* Close-meeting form — appears when user picks a close option */}
          {(closeMode === "office" || closeMode === "field") && (
            <div className="space-y-4 rounded-2xl border border-[#DCE9E6] bg-white p-4 dark:border-slate-700 dark:bg-slate-800/50">
              {closeMode === "field" && (
                <div className="flex items-start gap-3 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-200">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  Your current GPS location will be captured as the checkout stamp.
                </div>
              )}
              <label className="block">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Outcome notes <span className="text-rose-500">*</span></span>
                <p className="mt-0.5 text-xs text-slate-500">Client interest, next steps, blockers, follow-up date — required.</p>
                <textarea
                  rows={4}
                  value={outcome}
                  onChange={e => { setOutcome(e.target.value); if (err) setErr(null); }}
                  placeholder="e.g. Client viewed Units 4A and 5B. Interested in 5B at EGP 8.5M. Follow-up scheduled for next Tuesday."
                  className={`mt-2 w-full resize-none rounded-xl border bg-transparent px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-1 dark:text-white ${err ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200" : "border-[#DCE9E6] focus:border-[#0B4F4B] focus:ring-[#0B4F4B]/20 dark:border-slate-700"}`}
                />
              </label>
              {err && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600 dark:bg-rose-950/30 dark:text-rose-400">{err}</p>}
            </div>
          )}

          {/* Choose checkout source */}
          {closeMode === "choose" && (
            <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800/40 dark:bg-amber-950/20">
              <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">How are you checking out?</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setCloseMode("field")}
                  className="flex flex-col gap-1 rounded-xl border-2 border-emerald-300 bg-white p-3 text-left transition hover:border-emerald-500 dark:bg-slate-800"
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400"><MapPin className="h-4 w-4" />Close &amp; Check Out Now</span>
                  <span className="text-xs text-slate-500">Your GPS location is captured as today&apos;s checkout. Meeting notes required.</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCloseMode("office")}
                  className="flex flex-col gap-1 rounded-xl border-2 border-slate-200 bg-white p-3 text-left transition hover:border-[#0B4F4B] dark:bg-slate-800 dark:border-slate-700"
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200"><Lock className="h-4 w-4" />Close meeting only</span>
                  <span className="text-xs text-slate-500">You will check out from the office later. Meeting notes required.</span>
                </button>
              </div>
              <Button variant="outline" size="sm" onClick={() => setCloseMode("none")}>Cancel</Button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap justify-end gap-2 border-t border-[#DCE9E6] bg-[#F5F8F7]/50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/50">
          {(closeMode === "office" || closeMode === "field") ? (
            <>
              <Button variant="outline" onClick={() => { setCloseMode("none"); setErr(null); }}>Back</Button>
              <Button onClick={submitClose} disabled={fieldBusy} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]">
                {fieldBusy ? <><LoaderCircle className="h-4 w-4 animate-spin" />Getting location…</> : <><Check className="h-4 w-4" />{closeMode === "field" ? "Close & check out" : "Close meeting"}</>}
              </Button>
            </>
          ) : closeMode === "choose" ? null : needsClosure(visit) && visit.startedAt ? (
            <>
              <Button variant="outline" onClick={onClose}>Dismiss</Button>
              <Button onClick={() => setCloseMode("choose")} className="bg-amber-500 text-white hover:bg-amber-600"><Lock className="h-4 w-4" />Close with notes</Button>
            </>
          ) : (
            <Button variant="outline" onClick={onClose}>Dismiss</Button>
          )}
        </div>
      </div>
    </div>
  );
}

function DetailGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">{title}</p>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function DetailRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3 text-sm">
      <span className="mt-0.5 text-slate-400">{icon}</span>
      <span className="w-24 shrink-0 text-slate-500">{label}</span>
      <span className="flex-1 font-medium text-slate-900 dark:text-slate-100">{value}</span>
    </div>
  );
}

// ─── Form dialog ──────────────────────────────────────────────────────────────

function FormDialog({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#DCE9E6] px-6 py-5 dark:border-slate-800">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0B4F4B] dark:text-[#8FD4C6]">Client Meeting</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-950 dark:text-white">Request a new client meeting</h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>
        {/* Scrollable form body */}
        <div className="flex-1 overflow-y-auto">
          <OutsideMeetingForm onDone={onClose} />
        </div>
      </div>
    </div>
  );
}

// ─── Metric card ──────────────────────────────────────────────────────────────

function Metric({ label, value, detail, tone }: { label: string; value: string; detail: string; tone: "emerald" | "amber" | "slate" }) {
  const color = { emerald: "bg-emerald-500", amber: "bg-amber-500", slate: "bg-slate-400" }[tone];
  return (
    <div className="rounded-2xl border border-[#DCE9E6] bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
        <span className={`h-2 w-2 rounded-full ${color}`} />{label}
      </div>
      <div className="mt-2 flex items-end justify-between">
        <p className="text-2xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">{value}</p>
        <p className="text-xs text-slate-400">{detail}</p>
      </div>
    </div>
  );
}
