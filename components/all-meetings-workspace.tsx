"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, ExternalLink, Radio, X, Calendar, Clock, User, Phone, Building2, MapPin, FileText, Receipt, LogIn, LogOut, Navigation } from "lucide-react";

function WAIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
    </svg>
  );
}
import { Badge } from "@/components/ui/badge";
import { loadRequests, type VisitRequest } from "@/lib/requests-store";
import { employees } from "@/lib/mock-data";

const SALES_EMPLOYEES = employees.filter(e => e.department === "Sales");

function fmtDate(iso: string) {
  return new Date(`${iso}T00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function isGoogleMapsUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    return h === "google.com" || h === "maps.google.com" || h === "maps.app.goo.gl" || h === "goo.gl" || h.endsWith(".google.com");
  } catch { return false; }
}

function extractPlaceName(url: string): string {
  try {
    const m = url.match(/\/place\/([^/@?]+)/);
    if (m) return decodeURIComponent(m[1].replace(/\+/g, " "));
  } catch { /* ignore */ }
  return "Open in Maps";
}

function fmtDuration(startedAt: string, closedAt?: string | null): string {
  const end = closedAt ? new Date(closedAt).getTime() : Date.now();
  const mins = Math.floor((end - new Date(startedAt).getTime()) / 60000);
  if (mins < 1) return "<1m";
  return mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

function LiveDuration({ startedAt, closedAt }: { startedAt: string; closedAt?: string | null }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (closedAt) return;
    const id = setInterval(() => setTick(t => t + 1), 30000);
    return () => clearInterval(id);
  }, [closedAt]);
  return <span className="font-medium tabular-nums">{fmtDuration(startedAt, closedAt)}</span>;
}

function statusTone(s: string): "success" | "warning" | "danger" | "default" {
  const v = s?.toLowerCase();
  if (v === "approved") return "success";
  if (v === "pending" || v === "reschedule_pending") return "warning";
  if (v === "rejected" || v === "cancelled") return "danger";
  if (v === "cancellation_pending") return "warning";
  return "default";
}

function statusLabel(s: string): string {
  const map: Record<string, string> = {
    approved: "Approved",
    pending: "Pending",
    rejected: "Rejected",
    cancelled: "Cancelled",
    reschedule_pending: "Reschedule Pending",
    cancellation_pending: "Cancellation Pending",
  };
  return map[s?.toLowerCase()] ?? s;
}

export function AllMeetingsWorkspace() {
  const [meetings, setMeetings] = useState<VisitRequest[]>([]);
  const [empFilter, setEmpFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<VisitRequest | null>(null);

  useEffect(() => {
    function refresh() { setMeetings(loadRequests().visits); }
    refresh();
    setReady(true);
    window.addEventListener("opshub-requests-changed", refresh);
    return () => window.removeEventListener("opshub-requests-changed", refresh);
  }, []);

  const sorted = useMemo(() => {
    const ef = empFilter.trim();
    const sf = statusFilter.trim();
    const filtered = meetings.filter(m => {
      if (ef !== "all") {
        const empName = String(m.employeeName ?? "").trim();
        const emp = SALES_EMPLOYEES.find(e => e.name.trim() === empName);
        if (!emp || emp.id !== ef) return false;
      }
      if (sf !== "all") {
        const rawStatus = String(m.status ?? "").toLowerCase().trim();
        if (rawStatus !== sf) return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""));
  }, [meetings, empFilter, statusFilter]);

  if (!ready) return null;

  return (
    <div className="space-y-6 px-4 py-8">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <p className="text-xs font-bold uppercase tracking-wider text-[#0B4F4B]">Management</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">All Client Meetings</h1>
        <p className="text-sm text-slate-500">Every client meeting submitted across all sales agents.</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative">
          <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#0B4F4B]" />
          <select
            value={empFilter}
            onChange={e => setEmpFilter(e.target.value)}
            className="appearance-none rounded-xl border border-[#DCE9E6] bg-white py-2 pl-8 pr-8 text-sm text-slate-700 shadow-sm focus:border-[#0B4F4B] focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="all">All Sales</option>
            {SALES_EMPLOYEES.map(e => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400">▾</span>
        </div>
        <div className="relative">
          <FileText className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#0B4F4B]" />
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="appearance-none rounded-xl border border-[#DCE9E6] bg-white py-2 pl-8 pr-8 text-sm text-slate-700 shadow-sm focus:border-[#0B4F4B] focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="reschedule_pending">Reschedule Pending</option>
            <option value="cancellation_pending">Cancellation Pending</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400">▾</span>
        </div>
        <span className="ml-auto rounded-full bg-[#E8F3F1] px-3 py-1 text-xs font-semibold text-[#0B4F4B] dark:bg-slate-800 dark:text-[#8FD4C6]">
          {sorted.length} record{sorted.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Table */}
      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE9E6] bg-[#F5F8F7] px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-800">
          <p className="text-slate-500">No client meetings found.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#DCE9E6] dark:border-slate-700">
          <table className="w-full min-w-[800px] text-sm">
            <thead>
              <tr className="border-b border-[#DCE9E6] bg-[#F5F8F7] text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                <th className="px-4 py-3 text-left">Date / Time</th>
                <th className="px-4 py-3 text-left">Sales</th>
                <th className="px-4 py-3 text-left">Client</th>
                <th className="px-4 py-3 text-left">Phone</th>
                <th className="px-4 py-3 text-left">Project</th>
                <th className="px-4 py-3 text-left">Zone</th>
                <th className="px-4 py-3 text-left">Location</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Duration</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((m, i) => (
                <tr
                  key={m.id}
                  onClick={() => setSelected(m)}
                  className={`cursor-pointer border-b border-[#DCE9E6] transition last:border-0 hover:bg-[#F5F8F7] dark:border-slate-700 dark:hover:bg-slate-800/60 ${i % 2 === 0 ? "bg-white dark:bg-slate-900" : "bg-[#FAFCFB] dark:bg-slate-900/60"}`}
                >
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{fmtDate(m.date)}</span>
                    {m.time && <span className="mt-0.5 block text-xs text-slate-400">{m.time}</span>}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">{m.employeeName}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{m.clientName}</td>
                  <td className="px-4 py-3 whitespace-nowrap" onClick={e => e.stopPropagation()}>
                    {m.clientNumber ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-slate-500 dark:text-slate-400">{m.clientNumber}</span>
                        <a href={`tel:${m.clientNumber}`}
                          className="grid h-6 w-6 place-items-center rounded-full bg-[#E8F3F1] text-[#0B4F4B] transition hover:bg-[#DCE9E6] dark:bg-[#133E3C] dark:text-[#8FD4C6]">
                          <Phone className="h-3 w-3" />
                        </a>
                        <a href={`https://wa.me/${m.clientNumber.replace(/\D/g,"")}`} target="_blank" rel="noreferrer"
                          className="grid h-6 w-6 place-items-center rounded-full bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400">
                          <WAIcon />
                        </a>
                      </div>
                    ) : <span className="text-slate-300">—</span>}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{m.projectName || "—"}</td>
                  <td className="px-4 py-3 text-[#0B4F4B] dark:text-[#8FD4C6] whitespace-nowrap">{m.zone || "—"}</td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400 max-w-[180px]">
                    {m.meetingLocation ? (
                      isGoogleMapsUrl(m.meetingLocation) ? (
                        <a href={m.meetingLocation} target="_blank" rel="noopener noreferrer"
                          onClick={e => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[#0B4F4B] underline underline-offset-2 hover:text-[#063C39] dark:text-[#8FD4C6]">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />{extractPlaceName(m.meetingLocation)}
                        </a>
                      ) : (
                        <span className="line-clamp-2">{m.meetingLocation}</span>
                      )
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <Badge tone={statusTone(m.status)}>{statusLabel(m.status)}</Badge>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-500 dark:text-slate-400">
                    {m.startedAt ? (
                      <LiveDuration startedAt={m.startedAt} closedAt={m.closedAt} />
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                    <div className="inline-flex items-center justify-end gap-2">
                      {m.startedAt && !m.closed && (
                        <a href={`/tracking/${m.id}`}
                          target="_blank" rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700">
                          <Radio className="h-3 w-3 animate-pulse" />Track live
                        </a>
                      )}
                      <button onClick={() => setSelected(m)} title="View details"
                        className="rounded p-1.5 text-slate-400 hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-[#8FD4C6]">
                        <Eye className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && <MeetingDetailsModal meeting={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function Section({ title }: { title: string }) {
  return (
    <div className="mb-3 mt-5 first:mt-0 flex items-center gap-2">
      <span className="text-[10px] font-bold uppercase tracking-widest text-[#0B4F4B] dark:text-[#8FD4C6]">{title}</span>
      <div className="h-px flex-1 bg-[#DCE9E6] dark:bg-slate-700" />
    </div>
  );
}

function GpsLink({ lat, lng, accuracy }: { lat: number; lng: number; accuracy?: number }) {
  return (
    <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-[#0B4F4B] underline underline-offset-2 hover:text-[#063C39] dark:text-[#8FD4C6]">
      <MapPin className="h-3.5 w-3.5 shrink-0" />
      {lat.toFixed(6)}, {lng.toFixed(6)}
      {typeof accuracy === "number" && <span className="ml-1 text-slate-400 no-underline">±{Math.round(accuracy)}m</span>}
    </a>
  );
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: true });
}

function calcDuration(startIso: string, endIso?: string) {
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  const mins = Math.floor((end - start) / 60000);
  return mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

function MeetingDetailsModal({ meeting, onClose }: { meeting: VisitRequest; onClose: () => void }) {
  const isLive = Boolean(meeting.startedAt && !meeting.closed);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div
        className="flex max-h-[92vh] w-full sm:max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative flex items-start justify-between border-b border-[#DCE9E6] px-5 py-4 dark:border-slate-700">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#E8F3F1] dark:bg-[#133E3C]">
              <User className="h-5 w-5 text-[#0B4F4B] dark:text-[#8FD4C6]" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#0B4F4B] dark:text-[#8FD4C6]">Meeting Details</p>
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
            <Field icon={Calendar} label="Date">{fmtDate(meeting.date)}</Field>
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
                    className="inline-flex items-center gap-1 text-[#0B4F4B] underline underline-offset-2 hover:text-[#063C39] dark:text-[#8FD4C6]">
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
