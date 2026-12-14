"use client";

import { useState, type ReactNode } from "react";
import { ArrowRight, CalendarClock, CalendarX2, LogIn, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { CATEGORY_ICON } from "@/lib/category-palette";
import { avatarBg, fmtWeekdayDateYear, nameInitials, timeLabel } from "@/lib/format";
import { approvalOutcome, requestKind, type ApprovalKind } from "@/lib/meetings";
import type { VisitRequest } from "@/lib/requests-store";
import { cn } from "@/lib/utils";
import { ApprovalActions } from "@/components/meetings/approval-actions";
import { ApprovalDetailsDialog } from "@/components/meetings/approval-details-modal";
import { ClientContact, MeetingPlace } from "@/components/meetings/meeting-card";

export const KIND: Record<ApprovalKind, { label: string; icon: typeof MapPin; cls: string }> = {
  visit: { label: "Meeting request", icon: MapPin, cls: CATEGORY_ICON.teal },
  reschedule: { label: "Reschedule", icon: CalendarClock, cls: CATEGORY_ICON.blue },
  cancellation: { label: "Cancellation", icon: CalendarX2, cls: CATEGORY_ICON.orange },
};

export function KindTag({ kind }: { kind: ApprovalKind }) {
  const { label, icon: Icon, cls } = KIND[kind];
  return <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", cls)}><Icon className="h-3.5 w-3.5" aria-hidden />{label}</span>;
}

export function outcomePill(v: VisitRequest): { label: string; tone: "warning" | "success" | "danger" } {
  const o = approvalOutcome(v);
  if (o === "waiting") return { label: "Waiting", tone: "warning" };
  if (o === "declined") return { label: "Declined", tone: "danger" };
  return { label: v.status === "cancelled" ? "Cancelled" : "Approved", tone: v.status === "cancelled" ? "danger" : "success" };
}

const when = (date?: string, time?: string) => (date ? `${fmtWeekdayDateYear(date)} · ${timeLabel(time ?? "")}` : "—");

/** Who, when, where and why of one request. Shared by the card and the details dialog. */
export function RequestFacts({ req, full = false }: { req: VisitRequest; full?: boolean }) {
  const kind = requestKind(req);
  const rows: [string, ReactNode][] = [
    ["When", kind === "reschedule" ? (
      <span className="flex flex-wrap items-center gap-x-2">
        <span className="text-muted line-through decoration-1">{when(req.date, req.time)}</span>
        <ArrowRight className="h-3.5 w-3.5 text-muted" aria-label="moves to" />
        <span className="font-semibold">{when(req.rescheduleDate, req.rescheduleTime)}</span>
      </span>
    ) : when(req.date, req.time)],
    ["Where", <MeetingPlace key="w" zone={req.zone} location={req.meetingLocation} />],
    ["Client", <ClientContact key="c" name={req.clientName} number={req.clientNumber} size="sm" />],
  ];
  const why = kind === "reschedule" ? req.rescheduleReason : kind === "cancellation" ? req.cancelReason : req.notes;
  if (why) rows.push(["Why", why]);
  else if (kind === "visit") rows.push(["Why", <span key="n" className="italic text-muted">No notes added</span>]);
  if (full && req.checkInPreference) rows.push(["Check-in", req.checkInPreference === "field" ? "Prefers the meeting place" : "Prefers the office"]);
  const asked = kind === "reschedule" ? req.rescheduleRequestedAt : kind === "cancellation" ? req.cancelRequestedAt : req.submittedAt;
  if (full && asked) rows.push(["Requested", asked]);
  if (full && req.decidedAt && approvalOutcome(req) !== "waiting") rows.push(["Decided", req.decidedAt]);

  return (
    <dl className="space-y-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[4.75rem_1fr] gap-3">
          <dt className="pt-px text-muted">{k}</dt>
          <dd className="min-w-0 break-words text-primary">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function DecisionInfo({ req }: { req: VisitRequest }) {
  if (approvalOutcome(req) === "waiting") return null;
  const override = req.status === "approved" ? req.attendanceOverride : undefined;
  if (!override && !req.decisionNote) return null;
  return (
    <div className="space-y-2">
      {override && (
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 dark:text-brand-300">
          <LogIn className="h-3.5 w-3.5" aria-hidden />{override.checkIn ? "Check-in from the meeting zone" : "Check-in from the office"}
        </p>
      )}
      {req.decisionNote && <p className="rounded-md bg-slate-100 px-3 py-2 text-sm text-secondary dark:bg-slate-800">{req.decisionNote}</p>}
    </div>
  );
}

export function ApprovalCard({ req }: { req: VisitRequest }) {
  const [details, setDetails] = useState(false);
  const pill = outcomePill(req);
  const waiting = approvalOutcome(req) === "waiting";

  return (
    <article className="flex h-full flex-col rounded-xl border border-border bg-surface-card p-4" aria-labelledby={`req-${req.id}`}>
      <header className="flex items-start gap-3">
        <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold", avatarBg(req.employeeName), "dark:bg-slate-700 dark:text-slate-100")} aria-hidden>
          {nameInitials(req.employeeName)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-primary"><bdi>{req.employeeName}</bdi></p>
          <p className="truncate text-xs text-muted">{req.employeeRole}</p>
        </div>
        <StatusPill status={pill.label} tone={pill.tone} className="shrink-0" />
      </header>

      <div className="mt-3 space-y-1">
        <KindTag kind={requestKind(req)} />
        <h3 id={`req-${req.id}`} className="text-base font-semibold text-primary"><bdi>{req.projectName}</bdi></h3>
      </div>

      <div className="mt-3 flex-1 space-y-3">
        <RequestFacts req={req} />
        <DecisionInfo req={req} />
      </div>

      <footer className="mt-4 space-y-2 border-t border-border pt-3">
        {waiting && <ApprovalActions req={req} />}
        <Button variant="ghost" className="h-9 w-full text-sm" onClick={() => setDetails(true)}>All details</Button>
      </footer>

      {details && <ApprovalDetailsDialog req={req} onClose={() => setDetails(false)} />}
    </article>
  );
}
