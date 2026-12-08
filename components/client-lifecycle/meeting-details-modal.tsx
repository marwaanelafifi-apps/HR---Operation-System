"use client";

import { useEffect } from "react";
import { ExternalLink, Radio, X, Calendar, Clock, User, Phone, Building2, MapPin, FileText, LogIn, LogOut, Navigation } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { VisitRequest } from "@/lib/requests-store";
import { fmtDatePadded, fmtTime } from "@/lib/format";
import { isGoogleMapsUrl, extractPlaceName, statusTone } from "./meeting-utils";

function Section({ title }: { title: string }) {
  return (
    <div className="mb-3 mt-5 first:mt-0 flex items-center gap-2">
      <span className="text-[10px] font-bold uppercase tracking-widest text-brand-700 dark:text-brand-300">{title}</span>
      <div className="h-px flex-1 bg-brand-100 dark:bg-slate-700" />
    </div>
  );
}

function GpsLink({ lat, lng, accuracy }: { lat: number; lng: number; accuracy?: number }) {
  return (
    <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-brand-700 underline underline-offset-2 hover:text-brand-800 dark:text-brand-300">
      <MapPin className="h-3.5 w-3.5 shrink-0" />
      {lat.toFixed(6)}, {lng.toFixed(6)}
      {typeof accuracy === "number" && <span className="ml-1 text-slate-400 no-underline">±{Math.round(accuracy)}m</span>}
    </a>
  );
}

function calcDuration(startIso: string, endIso?: string) {
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  const mins = Math.floor((end - start) / 60000);
  return mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

export function MeetingDetailsModal({ meeting, onClose }: { meeting: VisitRequest; onClose: () => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);
  const isLive = Boolean(meeting.startedAt && !meeting.closed);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div
        className="flex max-h-[92vh] w-full sm:max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative flex items-start justify-between border-b border-brand-100 px-5 py-4 dark:border-slate-700">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 dark:bg-brand-800">
              <User className="h-5 w-5 text-brand-700 dark:text-brand-300" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-brand-700 dark:text-brand-300">Meeting Details</p>
              <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">{meeting.clientName}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{meeting.clientNumber || "No phone on file"}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 pl-2">
            {isLive && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-bold text-white">
                <Radio className="h-2.5 w-2.5 animate-pulse" />LIVE
              </span>
            )}
            <Badge tone={statusTone(meeting.status)} className="capitalize">{meeting.status}</Badge>
            <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 pb-6">

          {/* Live tracking banner */}
          {isLive && (
            <a href={`/tracking/${meeting.id}`} target="_blank" rel="noopener noreferrer"
              className="mt-4 flex items-center gap-3 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:border-emerald-800 dark:hover:bg-emerald-950/60">
              <Radio className="h-4 w-4 shrink-0 animate-pulse text-emerald-600 dark:text-emerald-400" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Live tracking active</p>
                <p className="text-[11px] text-emerald-600 dark:text-emerald-500">Tap to open the live location map →</p>
              </div>
            </a>
          )}

          {/* ── Meeting Info ── */}
          <Section title="Meeting Info" />
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <Field icon={Calendar} label="Date">{fmtDatePadded(meeting.date)}</Field>
            <Field icon={Clock} label="Scheduled time">{meeting.time || "—"}</Field>
            <Field icon={User} label="Sales agent">{meeting.employeeName}</Field>
            <Field icon={Phone} label="Client phone">{meeting.clientNumber || "—"}</Field>
            <Field icon={Building2} label="Project">{meeting.projectName || "—"}</Field>
            <Field icon={MapPin} label="Zone">{meeting.zone || "—"}</Field>
          </div>

          {/* ── Location ── */}
          <Section title="Location" />
          <div className="grid grid-cols-1 gap-y-3 text-sm">
            <Field icon={MapPin} label="Meeting location" wide>
              {meeting.meetingLocation ? (
                isGoogleMapsUrl(meeting.meetingLocation) ? (
                  <a href={meeting.meetingLocation} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-brand-700 underline underline-offset-2 hover:text-brand-800 dark:text-brand-300">
                    <ExternalLink className="h-3.5 w-3.5" />{extractPlaceName(meeting.meetingLocation)} ↗
                  </a>
                ) : meeting.meetingLocation
              ) : <span className="text-slate-400">—</span>}
            </Field>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Field icon={Navigation} label="Start point">
                {meeting.startLocation
                  ? <GpsLink lat={meeting.startLocation.lat} lng={meeting.startLocation.lng} accuracy={meeting.startLocation.accuracy} />
                  : <span className="italic text-slate-400">Not captured</span>}
              </Field>
              <Field icon={Navigation} label="Close point">
                {meeting.closeLocation
                  ? <GpsLink lat={meeting.closeLocation.lat} lng={meeting.closeLocation.lng} accuracy={meeting.closeLocation.accuracy} />
                  : <span className="italic text-slate-400">{meeting.closed ? "Not captured" : "—"}</span>}
              </Field>
            </div>
          </div>

          {/* ── Attendance & Location ── */}
          <Section title="Attendance & Location" />
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <Field icon={LogIn} label="Check-in">
              {meeting.attendanceOverride?.checkIn
                ? <span className="font-semibold text-emerald-700 dark:text-emerald-400">Meeting zone (forced)</span>
                : meeting.checkInPreference === "field"
                  ? <span className="text-blue-600 dark:text-blue-400">Field</span>
                  : <span className="text-slate-700 dark:text-slate-300">Office</span>}
            </Field>
            <Field icon={LogOut} label="Check-out">
              {meeting.checkOutSource === "field"
                ? <span className="text-blue-600 dark:text-blue-400">Field</span>
                : meeting.checkOutSource === "office"
                  ? <span className="text-slate-700 dark:text-slate-300">Office</span>
                  : <span className="italic text-slate-400">Pending</span>}
            </Field>
          </div>

          {/* ── Timeline ── */}
          {meeting.startedAt && (
            <>
              <Section title="Timeline" />
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <Field icon={Clock} label="Submitted">{meeting.submittedAt}</Field>
                {meeting.decidedAt
                  ? <Field icon={Clock} label="Approved at">{meeting.decidedAt}</Field>
                  : <div />}
                <Field icon={Clock} label="Started">{fmtTime(meeting.startedAt)}</Field>
                <Field icon={Clock} label="Ended">
                  {meeting.closedAt
                    ? fmtTime(meeting.closedAt)
                    : <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium"><Radio className="h-3 w-3 animate-pulse" />In progress</span>}
                </Field>
                <Field icon={Clock} label="Duration">
                  {calcDuration(meeting.startedAt, meeting.closedAt)}
                  {!meeting.closed && <span className="ml-1.5 text-[11px] font-semibold text-emerald-600">(live)</span>}
                </Field>
              </div>
            </>
          )}

          {/* ── Notes ── */}
          {(meeting.notes || meeting.outcomeNotes || meeting.decisionNote) && (
            <>
              <Section title="Notes" />
              <div className="grid grid-cols-1 gap-y-3 text-sm">
                {meeting.notes && <Field icon={FileText} label="Pre-meeting notes" wide>{meeting.notes}</Field>}
                {meeting.outcomeNotes && <Field icon={FileText} label="Outcome notes" wide>{meeting.outcomeNotes}</Field>}
                {meeting.decisionNote && <Field icon={FileText} label="Decision note" wide>{meeting.decisionNote}</Field>}
              </div>
            </>
          )}

          {/* submitted/decided when no timeline section shown */}
          {!meeting.startedAt && (
            <>
              <Section title="Timeline" />
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <Field icon={Clock} label="Submitted">{meeting.submittedAt}</Field>
                {meeting.decidedAt && <Field icon={Clock} label="Approved at">{meeting.decidedAt}</Field>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ icon: Icon, label, children, wide }: { icon: React.ElementType; label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <dt className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        <Icon className="h-3 w-3" />
        {label}
      </dt>
      <dd className="text-slate-800 dark:text-slate-100">{children}</dd>
    </div>
  );
}
