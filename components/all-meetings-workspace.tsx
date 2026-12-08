"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, Radio, User, Phone, MapPin, FileText } from "lucide-react";
import { WAIcon } from "@/components/ui/wa-icon";
import { Badge } from "@/components/ui/badge";
import { loadRequests, type VisitRequest } from "@/lib/requests-store";
import { getSalesEmployees } from "@/lib/deals-store";
import { fmtDatePadded } from "@/lib/format";
import { isGoogleMapsUrl, extractPlaceName, fmtDuration, statusTone, statusLabel } from "@/components/client-lifecycle/meeting-utils";
import { MeetingDetailsModal } from "@/components/client-lifecycle/meeting-details-modal";

function LiveDuration({ startedAt, closedAt }: { startedAt: string; closedAt?: string | null }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (closedAt) return;
    const id = setInterval(() => setTick(t => t + 1), 30000);
    return () => clearInterval(id);
  }, [closedAt]);
  return <span className="font-medium tabular-nums">{fmtDuration(startedAt, closedAt)}</span>;
}

export function AllMeetingsWorkspace() {
  const [meetings, setMeetings] = useState<VisitRequest[]>([]);
  const [empFilter, setEmpFilter] = useState("all");
  const [salesPeople] = useState(getSalesEmployees);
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
        const emp = salesPeople.find(e => e.name.trim() === empName);
        if (!emp || emp.id !== ef) return false;
      }
      if (sf !== "all") {
        const rawStatus = String(m.status ?? "").toLowerCase().trim();
        if (rawStatus !== sf) return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""));
  }, [meetings, empFilter, statusFilter, salesPeople]);

  if (!ready) return null;

  return (
    <div className="space-y-6 px-4 py-8">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-700">Management</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">All Client Meetings</h1>
        <p className="text-sm text-slate-500">Every client meeting submitted across all sales agents.</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative">
          <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-brand-700" />
          <select
            value={empFilter}
            onChange={e => setEmpFilter(e.target.value)}
            className="appearance-none rounded-xl border border-brand-100 bg-white py-2 pl-8 pr-8 text-sm text-slate-700 shadow-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="all">All Sales</option>
            {salesPeople.map(e => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400">▾</span>
        </div>
        <div className="relative">
          <FileText className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-brand-700" />
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="appearance-none rounded-xl border border-brand-100 bg-white py-2 pl-8 pr-8 text-sm text-slate-700 shadow-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
        <span className="ml-auto rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 dark:bg-slate-800 dark:text-brand-300">
          {sorted.length} record{sorted.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Table */}
      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-brand-100 bg-brand-25 px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-800">
          <p className="text-slate-500">No client meetings found.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-brand-100 dark:border-slate-700">
          <table className="w-full min-w-[800px] text-sm">
            <thead>
              <tr className="border-b border-brand-100 bg-brand-25 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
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
                  className={`cursor-pointer border-b border-brand-100 transition last:border-0 hover:bg-brand-25 dark:border-slate-700 dark:hover:bg-slate-800/60 ${i % 2 === 0 ? "bg-white dark:bg-slate-900" : "bg-brand-25 dark:bg-slate-900/60"}`}
                >
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{fmtDatePadded(m.date)}</span>
                    {m.time && <span className="mt-0.5 block text-xs text-slate-400">{m.time}</span>}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">{m.employeeName}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{m.clientName}</td>
                  <td className="px-4 py-3 whitespace-nowrap" onClick={e => e.stopPropagation()}>
                    {m.clientNumber ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-slate-500 dark:text-slate-400">{m.clientNumber}</span>
                        <a href={`tel:${m.clientNumber}`}
                          className="grid h-6 w-6 place-items-center rounded-full bg-brand-50 text-brand-700 transition hover:bg-brand-100 dark:bg-brand-800 dark:text-brand-300">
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
                  <td className="px-4 py-3 text-brand-700 dark:text-brand-300 whitespace-nowrap">{m.zone || "—"}</td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400 max-w-[180px]">
                    {m.meetingLocation ? (
                      isGoogleMapsUrl(m.meetingLocation) ? (
                        <a href={m.meetingLocation} target="_blank" rel="noopener noreferrer"
                          onClick={e => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-brand-700 underline underline-offset-2 hover:text-brand-800 dark:text-brand-300">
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
                        className="rounded p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-700 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-brand-300">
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
