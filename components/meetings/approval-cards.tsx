"use client";

import { useState } from "react";
import { AlertTriangle, Check, Clock3, Eye, LogIn, MapPin, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { approveReschedule, decide, type VisitRequest } from "@/lib/requests-store";
import { logAuditEvent } from "@/lib/audit-log";
import { useIdentity } from "@/components/identity-context";
import { MeetingDetailsModal } from "@/components/meetings/approval-details-modal";

export function RescheduleCard({ req }: { req: VisitRequest }) {
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [details, setDetails] = useState(false);

  function approveRescheduleReq() { approveReschedule(req.id); }
  function declineReschedule() { decide("visit", req.id, "approved", note.trim() || undefined); setDeclining(false); }

  return (
    <>
      {details && <MeetingDetailsModal req={req} cardKind="reschedule" onClose={() => setDetails(false)} />}
      <article className="rounded-2xl border border-blue-200 bg-white p-4 dark:border-blue-900 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-500 dark:bg-blue-950"><Clock3 className="h-4 w-4" /></span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-500">Reschedule Request</p>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{req.employeeName}<span className="font-normal text-slate-500"> · {req.employeeRole}</span></p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setDetails(true)} className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-brand-700 dark:hover:bg-slate-800" title="View meeting details"><Eye className="h-3.5 w-3.5" /></button>
          <Badge tone="warning">Pending</Badge>
        </div>
      </div>

      <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">{req.projectName}</p>

      <dl className="mt-2 space-y-1 border-t border-brand-100 pt-2.5 text-xs dark:border-slate-800">
        <div className="grid grid-cols-[80px_1fr] gap-2">
          <dt className="text-slate-500">Current</dt>
          <dd className="text-slate-700 dark:text-slate-200">{req.date} at {req.time}</dd>
        </div>
        <div className="grid grid-cols-[80px_1fr] gap-2">
          <dt className="font-semibold text-blue-600 dark:text-blue-400">New date</dt>
          <dd className="font-semibold text-slate-900 dark:text-slate-100">{req.rescheduleDate} at {req.rescheduleTime}</dd>
        </div>
        <div className="grid grid-cols-[80px_1fr] gap-2">
          <dt className="text-slate-500">Client</dt>
          <dd className="text-slate-700 dark:text-slate-200">{req.clientName} · {req.clientNumber}</dd>
        </div>
        {req.rescheduleReason && (
          <div className="grid grid-cols-[80px_1fr] gap-2">
            <dt className="text-slate-500">Reason</dt>
            <dd className="text-slate-700 dark:text-slate-200">{req.rescheduleReason}</dd>
          </div>
        )}
        {req.rescheduleRequestedAt && (
          <div className="grid grid-cols-[80px_1fr] gap-2">
            <dt className="text-slate-400">Requested</dt>
            <dd className="text-slate-400">{req.rescheduleRequestedAt}</dd>
          </div>
        )}
      </dl>

      <div className="mt-3 border-t border-brand-100 pt-3 dark:border-slate-800">
        {declining ? (
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Note (optional)</label>
            <input value={note} onChange={e => setNote(e.target.value)} className="w-full rounded-lg border border-brand-100 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700" placeholder="Why is rescheduling declined?" />
            <div className="flex gap-2">
              <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setDeclining(false)}>Back</Button>
              <Button className="h-8 flex-1 bg-brand-700 px-3 text-xs text-white hover:bg-brand-800" onClick={declineReschedule}><Check className="h-3.5 w-3.5" />Keep original</Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button className="h-8 flex-1 bg-blue-600 px-3 text-xs text-white hover:bg-blue-700" onClick={approveRescheduleReq}>
              <Check className="h-3.5 w-3.5" />Approve reschedule
            </Button>
            <Button variant="outline" className="h-8 flex-1 px-3 text-xs" onClick={() => setDeclining(true)}>Decline</Button>
          </div>
        )}
      </div>
    </article>
    </>
  );
}

export function CancellationCard({ req }: { req: VisitRequest }) {
  const [note, setNote] = useState("");
  const [declining, setDeclining] = useState(false);
  const [details, setDetails] = useState(false);

  function approveCancellation() { decide("visit", req.id, "cancelled", note.trim() || undefined); }
  function declineCancellation() { decide("visit", req.id, "approved", note.trim() || undefined); setDeclining(false); }

  return (
    <>
      {details && <MeetingDetailsModal req={req} cardKind="cancellation" onClose={() => setDetails(false)} />}
      <article className="rounded-2xl border border-rose-200 bg-white p-4 dark:border-rose-900 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-rose-50 text-rose-500 dark:bg-rose-950"><AlertTriangle className="h-4 w-4" /></span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-rose-500">Cancellation Request</p>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{req.employeeName}<span className="font-normal text-slate-500"> · {req.employeeRole}</span></p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setDetails(true)} className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-brand-700 dark:hover:bg-slate-800" title="View meeting details"><Eye className="h-3.5 w-3.5" /></button>
          <Badge tone="warning">Pending</Badge>
        </div>
      </div>

      <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">{req.projectName}</p>

      <dl className="mt-2 space-y-1 border-t border-brand-100 pt-2.5 text-xs dark:border-slate-800">
        <div className="grid grid-cols-[64px_1fr] gap-2">
          <dt className="text-slate-500">Date</dt>
          <dd className="text-slate-700 dark:text-slate-200">{req.date} at {req.time}</dd>
        </div>
        <div className="grid grid-cols-[64px_1fr] gap-2">
          <dt className="text-slate-500">Client</dt>
          <dd className="text-slate-700 dark:text-slate-200">{req.clientName} · {req.clientNumber}</dd>
        </div>
        <div className="grid grid-cols-[64px_1fr] gap-2">
          <dt className="text-slate-500">Zone</dt>
          <dd className="text-slate-700 dark:text-slate-200">{req.zone}</dd>
        </div>
        <div className="grid grid-cols-[64px_1fr] gap-2">
          <dt className="font-semibold text-rose-600 dark:text-rose-400">Reason</dt>
          <dd className="text-slate-900 dark:text-slate-100">{req.cancelReason}</dd>
        </div>
        {req.cancelRequestedAt && (
          <div className="grid grid-cols-[64px_1fr] gap-2">
            <dt className="text-slate-400">Requested</dt>
            <dd className="text-slate-400">{req.cancelRequestedAt}</dd>
          </div>
        )}
      </dl>

      <div className="mt-3 border-t border-brand-100 pt-3 dark:border-slate-800">
        {declining ? (
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Note (optional)</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-lg border border-brand-100 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700" placeholder="Why is this cancellation declined?" />
            <div className="flex gap-2">
              <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setDeclining(false)}>Back</Button>
              <Button className="h-8 flex-1 bg-brand-700 px-3 text-xs text-white hover:bg-brand-800" onClick={declineCancellation}><Check className="h-3.5 w-3.5" />Keep meeting</Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline" className="h-8 flex-1 border-brand-700 px-3 text-xs text-brand-700 hover:bg-brand-50" onClick={() => setDeclining(true)}>
              Decline
            </Button>
            <Button className="h-8 flex-1 bg-rose-600 px-3 text-xs text-white hover:bg-rose-700" onClick={approveCancellation}>
              <Check className="h-3.5 w-3.5" />Cancel meeting
            </Button>
          </div>
        )}
      </div>
    </article>
    </>
  );
}

export function VisitCard({ req }: { req: VisitRequest }) {
  const identity = useIdentity();
  const [note, setNote] = useState("");
  const [declining, setDeclining] = useState(false);
  const [approving, setApproving] = useState(false);
  const [details, setDetails] = useState(false);
  const [checkInOverride, setCheckInOverride] = useState<"auto" | "field" | "office">("auto");

  const tone = req.status === "approved" ? "success" : req.status === "rejected" ? "danger" : "warning";
  const label = req.status === "approved" ? "Approved" : req.status === "rejected" ? "Declined" : "Waiting";

  function confirmApprove() {
    const override = checkInOverride === "field"
      ? { checkIn: true, checkOut: false }
      : checkInOverride === "office"
        ? { checkIn: false, checkOut: false }
        : undefined;
    decide("visit", req.id, "approved", undefined, override);
    logAuditEvent({
      category: "hr", action: "outside_meeting_approved",
      actorId: identity.employeeId, actorName: identity.employeeName,
      subjectName: req.employeeName,
      description: `Outside meeting approved: ${req.employeeName}`,
      details: `${req.clientName}${req.projectName ? ` · ${req.projectName}` : ""}`,
    });
    setApproving(false);
  }

  return (
    <>
      {details && <MeetingDetailsModal req={req} cardKind="visit" onClose={() => setDetails(false)} />}
      <article className="rounded-2xl border border-brand-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-800 dark:text-brand-300"><MapPin className="h-4 w-4" /></span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Client Meeting</p>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{req.employeeName}<span className="font-normal text-slate-500"> · {req.employeeRole}</span></p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setDetails(true)} className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-brand-700 dark:hover:bg-slate-800" title="View meeting details"><Eye className="h-3.5 w-3.5" /></button>
          <Badge tone={tone}>{label}</Badge>
        </div>
      </div>

      <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">{req.projectName}</p>
      <p className="text-xs text-slate-400">{req.date} at {req.time}</p>

      <dl className="mt-2 space-y-1 border-t border-brand-100 pt-2.5 text-xs dark:border-slate-800">
        {([["Client", `${req.clientName} · ${req.clientNumber}`], ["Zone", req.zone], ["Location", req.meetingLocation], ...(req.notes ? [["Notes", req.notes]] : [])] as [string, string][]).map(([k, v]) => (
          <div key={k} className="grid grid-cols-[64px_1fr] gap-2">
            <dt className="text-slate-500">{k}</dt>
            <dd className="text-slate-700 dark:text-slate-200">{v}</dd>
          </div>
        ))}
      </dl>

      {req.status === "approved" && req.attendanceOverride && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-brand-100 bg-brand-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-brand-900">
          <LogIn className="h-3 w-3 text-brand-700 dark:text-brand-300" />
          <span className="text-[11px] font-semibold text-brand-700 dark:text-brand-300">
            {req.attendanceOverride.checkIn ? "Check-in: Meeting zone" : "Check-in: Office"}
          </span>
        </div>
      )}

      {req.decisionNote && (
        <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">Note: {req.decisionNote}</p>
      )}

      {req.status === "pending" && (
        <div className="mt-3 border-t border-brand-100 pt-3 dark:border-slate-800">
          {declining ? (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Reason for declining (optional)</label>
              <input value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-lg border border-brand-100 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700" />
              <div className="flex gap-2">
                <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setDeclining(false)}>Back</Button>
                <Button className="h-8 bg-rose-600 px-3 text-xs text-white hover:bg-rose-700" onClick={() => decide("visit", req.id, "rejected", note)}><X className="h-3.5 w-3.5" />Decline</Button>
              </div>
            </div>
          ) : approving ? (
            <div className="space-y-2.5 rounded-xl border border-brand-100 bg-brand-50 p-3 dark:border-slate-700 dark:bg-brand-900">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">Check-in override</p>
              <div className="space-y-1">
                {(["auto", "field", "office"] as const).map((opt) => (
                  <label key={opt} className="flex cursor-pointer items-center gap-2 rounded-md py-0.5">
                    <input
                      type="radio"
                      name={`checkin-override-${req.id}`}
                      checked={checkInOverride === opt}
                      onChange={() => setCheckInOverride(opt)}
                      className="h-3.5 w-3.5 accent-brand-700"
                    />
                    <span className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200">
                      <LogIn className="h-3 w-3 shrink-0 text-brand-700 dark:text-brand-300" />
                      {opt === "auto" && "Employee's own preference"}
                      {opt === "field" && "Force from meeting zone"}
                      {opt === "office" && "Force from office"}
                    </span>
                  </label>
                ))}
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">Checkout is always chosen by the employee.</p>
              <div className="flex gap-2">
                <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setApproving(false)}>Back</Button>
                <Button className="h-8 flex-1 bg-brand-700 px-3 text-xs text-white hover:bg-brand-800" onClick={confirmApprove}><Check className="h-3.5 w-3.5" />Confirm approve</Button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button className="h-8 flex-1 bg-brand-700 px-3 text-xs text-white hover:bg-brand-800" onClick={() => setApproving(true)}><Check className="h-3.5 w-3.5" />Approve</Button>
              <Button variant="outline" className="h-8 flex-1 px-3 text-xs" onClick={() => setDeclining(true)}>Decline</Button>
            </div>
          )}
        </div>
      )}
    </article>
    </>
  );
}
