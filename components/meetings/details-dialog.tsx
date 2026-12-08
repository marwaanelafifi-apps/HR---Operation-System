"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CalendarDays, Check, CheckCircle2, Clock3, ExternalLink, Hash, Link2, LoaderCircle, Lock, MapPin, Phone, StickyNote, User, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { WAIcon } from "@/components/ui/wa-icon";
import { closeVisit, type VisitRequest } from "@/lib/requests-store";
import { recordMeetingCheckOut } from "@/lib/attendance-store";
import { friendlyDate, timeLabel } from "@/lib/format";
import { needsClosure } from "@/lib/meetings";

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

// ─── Details / close dialog ───────────────────────────────────────────────────

type CloseMode = "none" | "choose" | "office" | "field";

export function DetailsDialog({ visit, onClose, onStopWatch }: { visit: VisitRequest; onClose: () => void; onStopWatch?: (id: string) => void }) {
  const [closeMode, setCloseMode] = useState<CloseMode>("none");
  const [outcome, setOutcome] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [fieldBusy, setFieldBusy] = useState(false);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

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
        <div className="flex items-start justify-between gap-3 border-b border-brand-100 px-6 py-5 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <StatusBadge status={visit.status} closed={visit.closed} />
              <span className="text-xs text-slate-400">#{visit.id.replace("omr-", "")}</span>
            </div>
            <h2 className="mt-2 truncate text-xl font-semibold tracking-tight text-slate-950 dark:text-white">{visit.projectName}</h2>
            <p className="mt-0.5 text-sm text-slate-500">{friendlyDate(visit.date)} · {timeLabel(visit.time)}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-slate-800">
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
                      className="grid h-7 w-7 place-items-center rounded-full bg-brand-50 text-brand-700 transition hover:bg-brand-100 dark:bg-brand-800 dark:text-brand-300">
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
                <a href={visit.meetingLocation} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 font-medium text-brand-700 hover:underline dark:text-brand-300">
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
              <div className="flex items-start gap-3 rounded-xl bg-brand-25 px-4 py-3 text-sm dark:bg-slate-800">
                <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <p className="leading-6 text-slate-700 dark:text-slate-200">{visit.notes}</p>
              </div>
            </DetailGroup>
          )}

          {visit.decisionNote && (
            <DetailGroup title="Decision note">
              <div className="rounded-xl bg-brand-25 px-4 py-3 text-sm dark:bg-slate-800">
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
            <div className="space-y-4 rounded-2xl border border-brand-100 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/50">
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
                  className={`mt-2 w-full resize-none rounded-xl border bg-transparent px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-1 dark:text-white ${err ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200" : "border-brand-100 focus:border-brand-700 focus:ring-brand-700/20 dark:border-slate-700"}`}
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
                  className="flex flex-col gap-1 rounded-xl border-2 border-slate-200 bg-white p-3 text-left transition hover:border-brand-700 dark:bg-slate-800 dark:border-slate-700"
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
        <div className="flex flex-wrap justify-end gap-2 border-t border-brand-100 bg-brand-25/50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/50">
          {(closeMode === "office" || closeMode === "field") ? (
            <>
              <Button variant="outline" onClick={() => { setCloseMode("none"); setErr(null); }}>Back</Button>
              <Button onClick={submitClose} disabled={fieldBusy} className="bg-brand-700 text-white hover:bg-brand-800">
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
