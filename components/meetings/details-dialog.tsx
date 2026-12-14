"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, Building2, Check, LoaderCircle, Lock, MapPin, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { StatusPill } from "@/components/ui/status-pill";
import { Textarea } from "@/components/ui/textarea";
import { closeVisit, type VisitRequest } from "@/lib/requests-store";
import { recordMeetingCheckOut } from "@/lib/attendance-store";
import { fmtWeekdayDateYear, friendlyDate, timeLabel } from "@/lib/format";
import { meetingStatus, needsClosure } from "@/lib/meetings";
import { ClientContact, MeetingPlace } from "@/components/meetings/meeting-card";
import { LiveLocationChip } from "@/components/meetings/live-location-chip";
import { cn } from "@/lib/utils";
import { useIdentity } from "@/components/identity-context";

type CloseMode = "none" | "choose" | "office" | "field";

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-primary">{title}</h3>
      {children}
    </section>
  );
}

function Rows({ rows }: { rows: [string, ReactNode | undefined][] }) {
  return (
    <dl className="space-y-1.5 text-sm">
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <div key={k} className="grid grid-cols-[7.5rem_1fr] gap-3">
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 break-words text-primary">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Note({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "success" }) {
  return (
    <p className={cn("rounded-md px-3 py-2.5 text-sm leading-6 text-primary", tone === "success" ? "bg-success-50 dark:bg-emerald-950" : "bg-brand-25 dark:bg-slate-800")}>
      {children}
    </p>
  );
}

const gpsLink = (p: { lat: number; lng: number }) => (
  <a href={`https://www.google.com/maps?q=${p.lat},${p.lng}`} target="_blank" rel="noopener noreferrer" className="tabular-nums text-link underline-offset-4 hover:text-link-hover hover:underline">
    {p.lat.toFixed(5)}, {p.lng.toFixed(5)}
  </a>
);

/**
 * Full meeting summary, and the place an employee closes a started meeting with outcome notes.
 * `readOnly` (managers in Team Pipeline) hides the close flow and adds the agent, the check-in
 * plan and a Track live link.
 */
export function DetailsDialog({ visit, onClose, onStopWatch, readOnly = false }: {
  visit: VisitRequest; onClose: () => void; onStopWatch?: (id: string) => void; readOnly?: boolean;
}) {
  const { employeeId } = useIdentity();
  const [closeMode, setCloseMode] = useState<CloseMode>("none");
  const [outcome, setOutcome] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [fieldBusy, setFieldBusy] = useState(false);
  const status = meetingStatus(visit);
  const awaitingClose = !readOnly && needsClosure(visit) && !!visit.startedAt;
  const live = !!visit.startedAt && !visit.closed;
  const checkInPlan = visit.attendanceOverride?.checkIn
    ? "At the meeting (set by the approver)"
    : visit.checkInPreference === "field" ? "At the meeting" : "At the office";
  const writing = closeMode === "office" || closeMode === "field";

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
        recordMeetingCheckOut(visit.id, visit.zone, visit.projectName, pos.coords.latitude, pos.coords.longitude, employeeId);
      } catch {
        recordMeetingCheckOut(visit.id, visit.zone, visit.projectName, undefined, undefined, employeeId);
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
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-lg flex-col gap-0 overflow-hidden p-0">
        <header className="border-b border-border px-5 py-4 pr-12 sm:px-6">
          <StatusPill status={status.label} tone={status.tone} />
          <DialogTitle className="mt-2 text-lg leading-snug"><bdi>{visit.projectName}</bdi></DialogTitle>
          <DialogDescription className="mt-1">{friendlyDate(visit.date)} · {timeLabel(visit.time)} · {visit.zone}</DialogDescription>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {awaitingClose && closeMode === "none" && (
            <p className="flex items-start gap-2.5 rounded-md bg-warning-50 px-3 py-2.5 text-sm text-warning-700 dark:bg-amber-950 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>This meeting isn&apos;t closed yet. Add outcome notes before today&apos;s checkout.</span>
            </p>
          )}
          {!readOnly && needsClosure(visit) && !visit.startedAt && closeMode === "none" && (
            <p className="flex items-start gap-2.5 rounded-md bg-slate-100 px-3 py-2.5 text-sm text-secondary dark:bg-slate-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>The meeting hasn&apos;t started. Tap <strong>Start</strong> on the meeting before you close it.</span>
            </p>
          )}

          {readOnly && (
            <Group title="Sales agent">
              <p className="text-sm text-primary"><bdi>{visit.employeeName}</bdi></p>
            </Group>
          )}

          <Group title="Client">
            <ClientContact name={visit.clientName} number={visit.clientNumber} size="sm" />
          </Group>

          <Group title="Place">
            <MeetingPlace zone={visit.zone} location={visit.meetingLocation} />
          </Group>

          {visit.startedAt && (
            <Group title="Location sharing">
              {!visit.closed && <LiveLocationChip updatedAt={visit.liveLocation?.updatedAt} />}
              <Rows rows={[
                ["At start", visit.startLocation ? gpsLink(visit.startLocation) : "No reading"],
                ["At close", visit.closed ? (visit.closeLocation ? gpsLink(visit.closeLocation) : "No reading") : undefined],
              ]} />
              <p className="text-xs text-muted">A reading shows where the phone was at that moment, not that the meeting took place.</p>
            </Group>
          )}

          <Group title="Schedule">
            <Rows rows={[
              ["Date", fmtWeekdayDateYear(visit.date)],
              ["Time", timeLabel(visit.time)],
              ["Requested", visit.submittedAt],
              [visit.status === "approved" ? "Approved" : "Decided", visit.decidedAt],
              ["Started", visit.startedAt ? new Date(visit.startedAt).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" }) : undefined],
              ["Closed", visit.closedAt],
              ["Check-in plan", readOnly ? checkInPlan : undefined],
              ["Checked out", visit.checkOutSource ? (visit.checkOutSource === "field" ? "From the meeting" : "From the office") : undefined],
            ]} />
          </Group>

          {visit.notes && <Group title="Request notes"><Note><bdi>{visit.notes}</bdi></Note></Group>}
          {visit.decisionNote && <Group title="Decision note"><Note>{visit.decisionNote}</Note></Group>}
          {visit.outcomeNotes && <Group title="Outcome"><Note tone="success"><bdi>{visit.outcomeNotes}</bdi></Note></Group>}

          {closeMode === "choose" && (
            <Group title="How are you checking out?">
              <div className="grid gap-2 sm:grid-cols-2">
                <button type="button" onClick={() => setCloseMode("field")}
                  className="flex flex-col gap-1 rounded-lg border border-border p-3 text-left transition-colors duration-fast hover:border-brand-700 hover:bg-brand-25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:hover:bg-brand-950">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-primary"><MapPin className="h-4 w-4 text-brand-700 dark:text-brand-300" aria-hidden />Close and check out now</span>
                  <span className="text-xs text-muted">Your current location is recorded as today&apos;s checkout.</span>
                </button>
                <button type="button" onClick={() => setCloseMode("office")}
                  className="flex flex-col gap-1 rounded-lg border border-border p-3 text-left transition-colors duration-fast hover:border-brand-700 hover:bg-brand-25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:hover:bg-brand-950">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-primary"><Building2 className="h-4 w-4 text-brand-700 dark:text-brand-300" aria-hidden />Close the meeting only</span>
                  <span className="text-xs text-muted">You&apos;ll check out from the office later.</span>
                </button>
              </div>
            </Group>
          )}

          {writing && (
            <div className="space-y-3">
              {closeMode === "field" && (
                <p className="flex items-start gap-2 rounded-md bg-info-50 px-3 py-2 text-xs text-info-700 dark:bg-blue-950 dark:text-blue-300">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  Your location is read once when you close, if the device allows it, and saved as the checkout.
                </p>
              )}
              <FormField label="Outcome notes" htmlFor="outcome-notes" required error={err ?? undefined} help="Client interest, next steps, blockers, follow-up date.">
                <Textarea id="outcome-notes" rows={4} value={outcome} aria-invalid={!!err}
                  onChange={e => { setOutcome(e.target.value); if (err) setErr(null); }}
                  placeholder="Client viewed units 4A and 5B, prefers 5B at EGP 8.5M. Follow-up next Tuesday."
                  className="text-base sm:text-sm" />
              </FormField>
            </div>
          )}
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-border px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          {readOnly ? (
            <>
              {live && (
                <Button asChild variant="outline">
                  <a href={`/tracking/${visit.id}`} target="_blank" rel="noopener noreferrer">
                    <Radio className="h-4 w-4" aria-hidden />Track live
                  </a>
                </Button>
              )}
              <Button variant="outline" onClick={onClose}>Done</Button>
            </>
          ) : writing ? (
            <>
              <Button variant="outline" onClick={() => { setCloseMode("choose"); setErr(null); }}>Back</Button>
              <Button onClick={submitClose} disabled={fieldBusy}>
                {fieldBusy
                  ? <><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />Reading location…</>
                  : <><Check className="h-4 w-4" aria-hidden />{closeMode === "field" ? "Close and check out" : "Close meeting"}</>}
              </Button>
            </>
          ) : closeMode === "choose" ? (
            <Button variant="outline" onClick={() => setCloseMode("none")}>Back</Button>
          ) : awaitingClose ? (
            <>
              <Button variant="outline" onClick={onClose}>Not now</Button>
              <Button onClick={() => setCloseMode("choose")}><Lock className="h-4 w-4" aria-hidden />Close with notes</Button>
            </>
          ) : (
            <Button variant="outline" onClick={onClose}>Done</Button>
          )}
        </footer>
      </DialogContent>
    </Dialog>
  );
}
