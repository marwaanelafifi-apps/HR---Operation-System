"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Phone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { WAIcon } from "@/components/ui/wa-icon";
import { requestCancellation, requestReschedule, type VisitRequest } from "@/lib/requests-store";
import { todayISO, friendlyDate, timeLabel } from "@/lib/format";
import { canStart, needsClosure } from "@/lib/meetings";

export function MeetingsTable({ list, onView, onStart }: { list: VisitRequest[]; onView: (v: VisitRequest) => void; onStart: (v: VisitRequest) => void }) {
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelErr, setCancelErr] = useState<string | null>(null);
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [reschedDate, setReschedDate] = useState("");
  const [reschedTime, setReschedTime] = useState("");
  const [reschedReason, setReschedReason] = useState("");
  const [reschedErr, setReschedErr] = useState<string | null>(null);
  const handleStart = onStart;
  const setDetailsFor = onView;

  return (
        <div className="overflow-hidden rounded-2xl border border-border bg-surface-card shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-brand-25 text-left dark:bg-slate-800/60">
                <tr>
                  <Th>Date / Time</Th>
                  <Th>Project</Th>
                  <Th>Client</Th>
                  <Th>Zone</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-100 dark:divide-slate-800">
                {list.map(v => (
                  <tr key={v.id} className="transition hover:bg-brand-25/60 dark:hover:bg-slate-800/40">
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
                            className="grid h-5 w-5 place-items-center rounded-full bg-brand-50 text-brand-700 transition hover:bg-brand-100 dark:bg-brand-800 dark:text-brand-300">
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
                              min={todayISO()}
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
