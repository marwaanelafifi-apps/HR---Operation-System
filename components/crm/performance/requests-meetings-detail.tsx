"use client";

import { useState } from "react";
import { ExternalLink, Radio } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DetailsDialog } from "@/components/meetings-workspace";
import { type CRMRequest } from "@/lib/crm-store";
import { type VisitRequest } from "@/lib/requests-store";
import { isMapsUrl, formatTimestamp, liveDuration } from "./helpers";

export function RequestsDetail({ requests, target }: { requests: CRMRequest[]; target: number }) {
  const [open, setOpen] = useState(false);
  const count = requests.length;
  const tone = count >= target ? "success" : count > 0 ? "warning" : "default";
  const label = count >= target ? "On target" : count > 0 ? "Partial" : "None";
  return (
    <div className="mb-3 rounded-xl border border-brand-100 dark:border-slate-700">
      <button
        onClick={() => { if (count > 0) setOpen(o => !o); }}
        className={`flex w-full items-center gap-3 p-3 ${count > 0 ? "cursor-pointer" : "cursor-default"}`}
      >
        <div className="flex-1 text-left">
          <p className="text-xs text-slate-400">Client Requests</p>
          <p className="text-xl font-semibold text-slate-900 dark:text-white">
            {count}<span className="text-sm font-normal text-slate-400">/{target}</span>
          </p>
        </div>
        <Badge tone={tone}>{label}</Badge>
        {count > 0 && <span className="text-xs text-slate-400">{open ? "▲" : "▼"}</span>}
      </button>
      {open && count > 0 && (
        <div className="border-t border-brand-100 dark:border-slate-700">
          {requests.map((r, i) => (
            <div key={r.id} className={`px-3 py-2.5 text-xs ${i < requests.length - 1 ? "border-b border-brand-100 dark:border-slate-700" : ""}`}>
              <div className="mb-1 flex items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-700 dark:bg-brand-800 dark:text-brand-300">{i + 1}</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">{r.clientName}</span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-500">{r.clientNumber}</span>
              </div>
              <div className="ml-7 flex flex-wrap gap-x-4 gap-y-1 text-slate-500">
                <span><span className="font-medium text-slate-600 dark:text-slate-300">Source:</span> {r.leadSource}</span>
                {r.budget && <span><span className="font-medium text-slate-600 dark:text-slate-300">Budget:</span> {r.budget}</span>}
                {r.feedback && <span className="w-full"><span className="font-medium text-slate-600 dark:text-slate-300">Feedback:</span> {r.feedback}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MeetingsDetail({ meetings, done }: { meetings: VisitRequest[]; done: boolean }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<VisitRequest | null>(null);
  const count = meetings.length;
  return (
    <div className="mb-4 rounded-xl border border-brand-100 dark:border-slate-700">
      <button
        onClick={() => { if (count > 0) setOpen(o => !o); }}
        className={`flex w-full items-center gap-3 p-3 ${count > 0 ? "cursor-pointer" : "cursor-default"}`}
      >
        <div className="flex-1 text-left">
          <p className="text-xs text-slate-400">Client Meetings</p>
          <p className="text-xl font-semibold text-slate-900 dark:text-white">{count}</p>
        </div>
        <Badge tone={done ? "success" : "default"}>{done ? "Done" : "None"}</Badge>
        {count > 0 && <span className="text-xs text-slate-400">{open ? "▲" : "▼"}</span>}
      </button>
      {open && count > 0 && (
        <div className="border-t border-brand-100 dark:border-slate-700">
          {meetings.map((m, i) => {
            const checkinLabel = m.attendanceOverride?.checkIn
              ? <span className="text-emerald-700 dark:text-emerald-400">Zone (forced)</span>
              : m.checkInPreference === "field"
                ? <span className="text-blue-600 dark:text-blue-400">Field</span>
                : <span>Office</span>;
            const checkoutLabel = m.checkOutSource
              ? (m.checkOutSource === "field" ? <span className="text-blue-600 dark:text-blue-400">Field</span> : <span>Office</span>)
              : <span className="italic text-slate-400">Pending</span>;
            const outcome = m.outcomeNotes || m.notes;

            return (
              <div key={m.id} className={`p-4 text-xs ${i < meetings.length - 1 ? "border-b border-brand-100 dark:border-slate-700" : ""}`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[10px] font-bold text-brand-700 dark:bg-brand-800 dark:text-brand-300">{i + 1}</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{m.clientName}</span>
                  {m.startedAt && !m.closed && (
                    <a href={`/tracking/${m.id}`} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-emerald-700">
                      <Radio className="h-2.5 w-2.5 animate-pulse" />Track live
                    </a>
                  )}
                  <div className="ml-auto flex items-center gap-2">
                    {m.status && (
                      <Badge tone={m.status === "approved" ? "success" : m.status === "rejected" ? "danger" : "default"}>
                        {m.status}
                      </Badge>
                    )}
                    <button onClick={e => { e.stopPropagation(); setSelected(m); }}
                      className="rounded-md px-2 py-0.5 text-[10px] font-semibold text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-slate-700">
                      View
                    </button>
                  </div>
                </div>
                <dl className="ml-7 mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5">
                  {m.projectName && <div className="flex gap-1.5"><dt className="shrink-0 text-slate-400">Project</dt><dd className="font-medium text-slate-700 dark:text-slate-200">{m.projectName}</dd></div>}
                  {m.zone && <div className="flex gap-1.5"><dt className="shrink-0 text-slate-400">Zone</dt><dd className="font-medium text-slate-700 dark:text-slate-200">{m.zone}</dd></div>}
                  {m.time && <div className="flex gap-1.5"><dt className="shrink-0 text-slate-400">Time</dt><dd className="font-medium text-slate-700 dark:text-slate-200">{m.time}</dd></div>}
                  {m.meetingLocation && (
                    <div className="flex gap-1.5">
                      <dt className="shrink-0 text-slate-400">Location</dt>
                      <dd>{isMapsUrl(m.meetingLocation)
                        ? <a href={m.meetingLocation} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800 dark:text-brand-300"><ExternalLink className="h-3 w-3" />Maps link</a>
                        : <span className="font-medium text-slate-700 dark:text-slate-200">{m.meetingLocation}</span>}
                      </dd>
                    </div>
                  )}
                  {m.startedAt && (
                    <>
                      <div className="flex gap-1.5"><dt className="shrink-0 text-slate-400">Started</dt><dd className="font-medium text-slate-700 dark:text-slate-200">{formatTimestamp(m.startedAt)}</dd></div>
                      <div className="flex gap-1.5"><dt className="shrink-0 text-slate-400">Duration</dt><dd className="font-medium text-slate-700 dark:text-slate-200">{liveDuration(m.startedAt, m.closedAt)}{!m.closed && <span className="ml-1 text-emerald-600 dark:text-emerald-400">(live)</span>}</dd></div>
                    </>
                  )}
                  <div className="flex gap-1.5"><dt className="shrink-0 text-slate-400">Check-in</dt><dd className="font-medium">{checkinLabel}</dd></div>
                  <div className="flex gap-1.5"><dt className="shrink-0 text-slate-400">Check-out</dt><dd className="font-medium">{checkoutLabel}</dd></div>
                </dl>
                <div className="ml-7 mt-1.5 space-y-1">
                  {m.startLocation && (
                    <div className="flex gap-1.5">
                      <span className="shrink-0 text-slate-400">Start GPS</span>
                      <a href={`https://www.google.com/maps?q=${m.startLocation.lat},${m.startLocation.lng}`} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800 dark:text-brand-300">{m.startLocation.lat.toFixed(5)}, {m.startLocation.lng.toFixed(5)}</a>
                    </div>
                  )}
                  {m.closeLocation && (
                    <div className="flex gap-1.5">
                      <span className="shrink-0 text-slate-400">Close GPS</span>
                      <a href={`https://www.google.com/maps?q=${m.closeLocation.lat},${m.closeLocation.lng}`} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800 dark:text-brand-300">{m.closeLocation.lat.toFixed(5)}, {m.closeLocation.lng.toFixed(5)}</a>
                    </div>
                  )}
                  <div className="flex gap-1.5">
                    <span className="shrink-0 text-slate-400">{m.outcomeNotes ? "Outcome" : "Notes"}</span>
                    {outcome ? <span className="font-medium text-slate-700 dark:text-slate-200">{outcome}</span> : <span className="italic text-slate-400">No notes</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {selected && <DetailsDialog visit={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
