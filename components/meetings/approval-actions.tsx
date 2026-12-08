"use client";

import { useState } from "react";
import { Check, LogIn, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { approveReschedule, decide, type VisitRequest } from "@/lib/requests-store";
import { logAuditEvent } from "@/lib/audit-log";
import { requestKind, type ApprovalKind } from "@/lib/meetings";
import { useIdentity } from "@/components/identity-context";

type Actor = { employeeId: string; employeeName: string };
type Override = "auto" | "field" | "office";

function approve(req: VisitRequest, actor: Actor, override: Override) {
  const kind = requestKind(req);
  if (kind === "reschedule") { approveReschedule(req.id); return; }
  if (kind === "cancellation") { decide("visit", req.id, "cancelled", undefined); return; }
  const attendance = override === "field" ? { checkIn: true, checkOut: false } : override === "office" ? { checkIn: false, checkOut: false } : undefined;
  decide("visit", req.id, "approved", undefined, attendance);
  logAuditEvent({
    category: "hr", action: "outside_meeting_approved",
    actorId: actor.employeeId, actorName: actor.employeeName,
    subjectName: req.employeeName,
    description: `Outside meeting approved: ${req.employeeName}`,
    details: `${req.clientName}${req.projectName ? ` · ${req.projectName}` : ""}${req.zone ? ` · ${req.zone}` : ""}`,
  });
}

/** Declining a reschedule or cancellation keeps the meeting approved as it was. */
function decline(req: VisitRequest, actor: Actor, note: string) {
  const kind = requestKind(req);
  if (kind !== "visit") { decide("visit", req.id, "approved", note); return; }
  decide("visit", req.id, "rejected", note);
  logAuditEvent({
    category: "hr", action: "outside_meeting_declined",
    actorId: actor.employeeId, actorName: actor.employeeName,
    subjectName: req.employeeName,
    description: `Outside meeting declined: ${req.employeeName}`,
    details: [req.clientName, req.projectName, note].filter(Boolean).join(" · "),
  });
}

const COPY: Record<ApprovalKind, { approve: string; declineTitle: string; declineBody: string; declineConfirm: string; placeholder: string }> = {
  visit: {
    approve: "Approve", declineTitle: "Decline meeting request", declineBody: "The employee sees your note with the decision.",
    declineConfirm: "Decline request", placeholder: "Client already has a meeting booked this week with another agent.",
  },
  reschedule: {
    approve: "Approve new time", declineTitle: "Decline reschedule", declineBody: "The meeting keeps its original date and time. The employee sees your note.",
    declineConfirm: "Keep original time", placeholder: "The original slot works better for the client's site tour.",
  },
  cancellation: {
    approve: "Approve cancellation", declineTitle: "Decline cancellation", declineBody: "The meeting stays booked. The employee sees your note.",
    declineConfirm: "Keep meeting", placeholder: "Please attend; the client confirmed this morning.",
  },
};

const OVERRIDE_LABEL: Record<Override, string> = {
  auto: "Employee's own preference",
  field: "Force from meeting zone",
  office: "Force from office",
};

function DeclineDialog({ req, onClose, onConfirm }: { req: VisitRequest; onClose: () => void; onConfirm: (note: string) => void }) {
  const copy = COPY[requestKind(req)];
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const submit = () => {
    if (note.trim().length < 5) { setError("Write a short reason (at least 5 characters) so the employee knows why."); return; }
    onConfirm(note.trim());
  };
  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md">
        <DialogHeader>
          <DialogTitle>{copy.declineTitle}</DialogTitle>
          <DialogDescription>{req.employeeName} · {req.projectName}. {copy.declineBody}</DialogDescription>
        </DialogHeader>
        <FormField label="Reason" htmlFor={`decline-${req.id}`} required error={error}>
          <Textarea id={`decline-${req.id}`} rows={3} autoFocus value={note} aria-invalid={!!error} className="text-base sm:text-sm"
            onChange={e => { setNote(e.target.value); setError(undefined); }} placeholder={copy.placeholder} />
        </FormField>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Back</Button>
          <Button variant={requestKind(req) === "visit" ? "destructive" : "default"} onClick={submit}>{copy.declineConfirm}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Approve / Decline for one waiting request. A meeting approval first offers the check-in override. */
export function ApprovalActions({ req, onDone }: { req: VisitRequest; onDone?: () => void }) {
  const identity = useIdentity();
  const kind = requestKind(req);
  const [approving, setApproving] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [override, setOverride] = useState<Override>("auto");
  const btn = "h-10 w-full min-w-0 whitespace-nowrap min-[420px]:w-auto min-[420px]:flex-1 sm:h-9";

  if (approving) {
    return (
      <div className="space-y-3 rounded-lg bg-brand-25 p-3 dark:bg-brand-950">
        <fieldset>
          <legend className="text-sm font-semibold text-primary">Check-in override</legend>
          <div className="mt-2 space-y-1">
            {(["auto", "field", "office"] as const).map(opt => (
              <label key={opt} className="flex min-h-[2.25rem] cursor-pointer items-center gap-2.5 text-sm text-primary">
                <input type="radio" name={`override-${req.id}`} checked={override === opt} onChange={() => setOverride(opt)} className="h-4 w-4 accent-brand-700" />
                <LogIn className="h-3.5 w-3.5 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden />
                {OVERRIDE_LABEL[opt]}
                {opt === "auto" && req.checkInPreference && (
                  <span className="text-xs text-muted">({req.checkInPreference === "field" ? "meeting place" : "office"})</span>
                )}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-xs text-muted">Checkout is always chosen by the employee.</p>
        <div className="flex gap-2">
          <Button variant="outline" className={btn} onClick={() => setApproving(false)}>Back</Button>
          <Button className={btn} onClick={() => { approve(req, identity, override); setApproving(false); onDone?.(); }}>
            <Check className="h-4 w-4" aria-hidden />Confirm approve
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-2 min-[420px]:flex-row">
        <Button
          variant={kind === "cancellation" ? "destructive" : "default"}
          className={btn}
          onClick={() => { if (kind === "visit") setApproving(true); else { approve(req, identity, "auto"); onDone?.(); } }}
        >
          <Check className="h-4 w-4" aria-hidden />{COPY[kind].approve}
        </Button>
        <Button variant="outline" className={btn} onClick={() => setDeclining(true)}>
          <X className="h-4 w-4" aria-hidden />Decline
        </Button>
      </div>
      {declining && (
        <DeclineDialog req={req} onClose={() => setDeclining(false)}
          onConfirm={note => { decline(req, identity, note); setDeclining(false); onDone?.(); }} />
      )}
    </>
  );
}
