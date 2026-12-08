"use client";

import { useEffect, useState } from "react";
import { Check, LogIn, MapPin, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { approveReschedule, decide, type VisitRequest } from "@/lib/requests-store";
import { logAuditEvent } from "@/lib/audit-log";
import { useIdentity } from "@/components/identity-context";

function extractPlaceName(url: string): string {
  try {
    const m = url.match(/\/place\/([^/@?]+)/);
    if (m) return decodeURIComponent(m[1].replace(/\+/g, " "));
  } catch { /* ignore */ }
  return "Open in Maps";
}

export function MeetingDetailsModal({ req, onClose, cardKind }: {
  req: VisitRequest;
  onClose: () => void;
  cardKind: "visit" | "reschedule" | "cancellation";
}) {
  const identity = useIdentity();
  const [declining, setDeclining] = useState(false);
  const [approving, setApproving] = useState(false);
  const [note, setNote] = useState("");
  const [checkInOverride, setCheckInOverride] = useState<"auto" | "field" | "office">("auto");

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [onClose]);

  function doApproveVisit() {
    const override = checkInOverride === "field" ? { checkIn: true, checkOut: false } : checkInOverride === "office" ? { checkIn: false, checkOut: false } : undefined;
    decide("visit", req.id, "approved", undefined, override);
    logAuditEvent({
      category: "hr", action: "outside_meeting_approved",
      actorId: identity.employeeId, actorName: identity.employeeName,
      subjectName: req.employeeName,
      description: `Outside meeting approved: ${req.employeeName}`,
      details: `${req.clientName}${req.projectName ? ` · ${req.projectName}` : ""}${req.zone ? ` · ${req.zone}` : ""}`,
    });
    onClose();
  }
  function doDeclineVisit() {
    decide("visit", req.id, "rejected", note.trim() || undefined);
    logAuditEvent({
      category: "hr", action: "outside_meeting_declined",
      actorId: identity.employeeId, actorName: identity.employeeName,
      subjectName: req.employeeName,
      description: `Outside meeting declined: ${req.employeeName}`,
      details: [req.clientName, req.projectName, note.trim() || undefined].filter(Boolean).join(" · ") || undefined,
    });
    onClose();
  }
  function doApproveReschedule() { approveReschedule(req.id); onClose(); }
  function doDeclineReschedule() { decide("visit", req.id, "approved", note.trim() || undefined); onClose(); }
  function doApproveCancellation() { decide("visit", req.id, "cancelled", undefined); onClose(); }
  function doDeclineCancellation() { decide("visit", req.id, "approved", note.trim() || undefined); onClose(); }

  const rows: [string, string | undefined][] = [
    ["Employee", `${req.employeeName} · ${req.employeeRole}`],
    ["Date & time", `${req.date} at ${req.time}`],
    ...(cardKind === "reschedule" ? [["New date", `${req.rescheduleDate} at ${req.rescheduleTime}`] as [string, string]] : []),
    ["Client", `${req.clientName} · ${req.clientNumber}`],
    ["Zone", req.zone],
    ["Location", req.meetingLocation],
    ["Preference", req.checkInPreference ? `Check-in: ${req.checkInPreference}` : undefined],
    ...(req.notes ? [["Notes", req.notes] as [string, string]] : []),
    ...(cardKind === "reschedule" && req.rescheduleReason ? [["Reschedule reason", req.rescheduleReason] as [string, string]] : []),
    ...(cardKind === "cancellation" && req.cancelReason ? [["Cancel reason", req.cancelReason] as [string, string]] : []),
    ...(req.submittedAt ? [["Submitted", req.submittedAt] as [string, string]] : []),
  ];

  const headerColor = cardKind === "cancellation" ? "bg-rose-50 text-rose-500 dark:bg-rose-950" : cardKind === "reschedule" ? "bg-blue-50 text-blue-500 dark:bg-blue-950" : "bg-brand-50 text-brand-700 dark:bg-brand-800 dark:text-brand-300";
  const headerLabel = cardKind === "cancellation" ? "Cancellation Request" : cardKind === "reschedule" ? "Reschedule Request" : "Client Meeting";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-brand-100 px-5 py-4 dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <span className={`grid h-8 w-8 place-items-center rounded-lg ${headerColor}`}><MapPin className="h-4 w-4" /></span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{headerLabel}</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{req.projectName}</p>
            </div>
          </div>
          <button onClick={onClose} className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
        </div>

        {/* Details */}
        <dl className="max-h-[50vh] divide-y divide-brand-100 overflow-y-auto dark:divide-slate-700">
          {rows.filter(([, v]) => v).map(([k, v]) => {
            const isUrl = typeof v === "string" && (v.startsWith("http://") || v.startsWith("https://"));
            const isNew = k === "New date";
            return (
              <div key={k} className="grid grid-cols-[110px_1fr] gap-3 px-5 py-2.5">
                <dt className={`pt-0.5 text-xs ${isNew ? "font-semibold text-blue-600 dark:text-blue-400" : "text-slate-500"}`}>{k}</dt>
                <dd className={`text-sm ${isNew ? "font-semibold text-slate-900 dark:text-slate-100" : "text-slate-800 dark:text-slate-200"}`}>
                  {isUrl ? (
                    <a href={v} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-700 underline underline-offset-2 hover:text-brand-800 dark:text-brand-300">
                      {extractPlaceName(v)} ↗
                    </a>
                  ) : v}
                </dd>
              </div>
            );
          })}
        </dl>

        {/* Actions */}
        <div className="border-t border-brand-100 px-5 py-4 dark:border-slate-700">
          {/* Visit: decline flow */}
          {cardKind === "visit" && declining && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Reason for declining (optional)</label>
              <input value={note} onChange={e => setNote(e.target.value)} className="w-full rounded-lg border border-brand-100 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700" />
              <div className="flex gap-2">
                <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setDeclining(false)}>Back</Button>
                <Button className="h-8 bg-rose-600 px-3 text-xs text-white hover:bg-rose-700" onClick={doDeclineVisit}><X className="h-3.5 w-3.5" />Decline</Button>
              </div>
            </div>
          )}
          {/* Visit: check-in override flow */}
          {cardKind === "visit" && approving && !declining && (
            <div className="space-y-2.5 rounded-xl border border-brand-100 bg-brand-50 p-3 dark:border-slate-700 dark:bg-brand-900">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">Check-in override</p>
              <div className="space-y-1">
                {(["auto", "field", "office"] as const).map(opt => (
                  <label key={opt} className="flex cursor-pointer items-center gap-2 py-0.5">
                    <input type="radio" name={`modal-override-${req.id}`} checked={checkInOverride === opt} onChange={() => setCheckInOverride(opt)} className="h-3.5 w-3.5 accent-brand-700" />
                    <span className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200">
                      <LogIn className="h-3 w-3 shrink-0 text-brand-700 dark:text-brand-300" />
                      {opt === "auto" && "Employee's own preference"}
                      {opt === "field" && "Force from meeting zone"}
                      {opt === "office" && "Force from office"}
                    </span>
                  </label>
                ))}
              </div>
              <p className="text-[10px] text-slate-500">Checkout is always chosen by the employee.</p>
              <div className="flex gap-2">
                <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setApproving(false)}>Back</Button>
                <Button className="h-8 flex-1 bg-brand-700 px-3 text-xs text-white hover:bg-brand-800" onClick={doApproveVisit}><Check className="h-3.5 w-3.5" />Confirm approve</Button>
              </div>
            </div>
          )}
          {/* Visit: main buttons */}
          {cardKind === "visit" && !declining && !approving && (
            <div className="flex gap-2">
              <Button className="h-8 flex-1 bg-brand-700 px-3 text-xs text-white hover:bg-brand-800" onClick={() => setApproving(true)}><Check className="h-3.5 w-3.5" />Approve</Button>
              <Button variant="outline" className="h-8 flex-1 px-3 text-xs" onClick={() => setDeclining(true)}>Decline</Button>
            </div>
          )}

          {/* Reschedule: decline flow */}
          {cardKind === "reschedule" && declining && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Note (optional)</label>
              <input value={note} onChange={e => setNote(e.target.value)} className="w-full rounded-lg border border-brand-100 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700" placeholder="Why is rescheduling declined?" />
              <div className="flex gap-2">
                <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setDeclining(false)}>Back</Button>
                <Button className="h-8 flex-1 bg-brand-700 px-3 text-xs text-white hover:bg-brand-800" onClick={doDeclineReschedule}><Check className="h-3.5 w-3.5" />Keep original</Button>
              </div>
            </div>
          )}
          {cardKind === "reschedule" && !declining && (
            <div className="flex gap-2">
              <Button className="h-8 flex-1 bg-blue-600 px-3 text-xs text-white hover:bg-blue-700" onClick={doApproveReschedule}><Check className="h-3.5 w-3.5" />Approve reschedule</Button>
              <Button variant="outline" className="h-8 flex-1 px-3 text-xs" onClick={() => setDeclining(true)}>Decline</Button>
            </div>
          )}

          {/* Cancellation: decline flow */}
          {cardKind === "cancellation" && declining && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Note (optional)</label>
              <input value={note} onChange={e => setNote(e.target.value)} className="w-full rounded-lg border border-brand-100 bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700" placeholder="Why is this cancellation declined?" />
              <div className="flex gap-2">
                <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setDeclining(false)}>Back</Button>
                <Button className="h-8 flex-1 bg-brand-700 px-3 text-xs text-white hover:bg-brand-800" onClick={doDeclineCancellation}><Check className="h-3.5 w-3.5" />Keep meeting</Button>
              </div>
            </div>
          )}
          {cardKind === "cancellation" && !declining && (
            <div className="flex gap-2">
              <Button variant="outline" className="h-8 flex-1 border-brand-700 px-3 text-xs text-brand-700 hover:bg-brand-50" onClick={() => setDeclining(true)}>Decline</Button>
              <Button className="h-8 flex-1 bg-rose-600 px-3 text-xs text-white hover:bg-rose-700" onClick={doApproveCancellation}><Check className="h-3.5 w-3.5" />Cancel meeting</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
