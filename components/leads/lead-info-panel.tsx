"use client";

import { useState } from "react";
import { Check, ChevronDown, Clock, Handshake, Phone, Plus, Star, UserCircle2, UserPlus } from "lucide-react";
import { WAIcon } from "@/components/ui/wa-icon";
import { StatusPill } from "@/components/ui/status-pill";
import { cn } from "@/lib/utils";
import { type Lead, type LeadAction, type LeadNote, type LeadsIdentity, type LeadStatus, LEAD_STATUSES, updateLeadStatus } from "@/lib/leads-store";
import { hasPermission } from "@/lib/permissions-store";
import { isLeadsReadOnly } from "@/lib/access";
import { fmtDateGB, fmtDatePadded, nameInitials, toWhatsAppNumber } from "@/lib/format";
import { dealsAccessFor } from "@/lib/deals-access";
import { getDealByLeadId, isBrokerEditable } from "@/lib/deals-store";
import type { CRMRequest } from "@/lib/crm-store";
import type { VisitRequest } from "@/lib/requests-store";
import { avatarColor, fmtDateTime, isLRNote, parseLRNote } from "./helpers";
import { StarRating } from "./star-rating";

interface LeadInfoPanelProps {
  lead: Lead;
  identity: LeadsIdentity;
  actions: LeadAction[];
  notes: LeadNote[];
  linkedReqs: CRMRequest[];
  linkedMtgs: VisitRequest[];
  avgDisplayStars: number;
  hasCurrentUserRated: boolean;
  ratingStars: number;
  ratingNote: string;
  ratingError: string;
  onRatingStars: (n: number) => void;
  onRatingNote: (s: string) => void;
  onRatingError: (s: string) => void;
  onSubmitRating: () => void;
  onAssign: () => void;
  onCreateDeal: () => void;
  onSubmitDeal: () => void;
  onLogRequest: () => void;
  onLogMeeting: () => void;
  onRefresh: () => void;
}

export function LeadInfoPanel({
  lead, identity, actions, notes, linkedReqs, linkedMtgs,
  avgDisplayStars, hasCurrentUserRated,
  ratingStars, ratingNote, ratingError,
  onRatingStars, onRatingNote, onRatingError, onSubmitRating,
  onAssign, onCreateDeal, onSubmitDeal, onLogRequest, onLogMeeting, onRefresh,
}: LeadInfoPanelProps) {
  const [statusOpen, setStatusOpen] = useState(false);
  const readOnly = isLeadsReadOnly(identity.employeeRole);
  const canSeeRating = hasPermission(identity.employeeRole, "view_lead_rating");
  const ratingNotes  = notes.filter(n => isLRNote(n.comment));
  const existingDeal = getDealByLeadId(lead.id);

  const fields: [string, string][] = [
    ["Interest", lead.interestType || "—"],
    ["Unit Type", lead.unitType || "—"],
    ["Budget", lead.budget || "—"],
    ["Project", lead.project || "—"],
    ["Source", lead.source || "—"],
    ["Channel", lead.channel || "—"],
    ["Marketing Agent", lead.submittedByName || "—"],
    ...(identity.isFullAccess || identity.isMarketing ? [["Created", fmtDatePadded(lead.createdAt?.slice(0, 10) || lead.leadDate)] as [string, string]] : []),
    ["Lead Date", fmtDateGB(lead.leadDate)],
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Contact card */}
      <div className="rounded-2xl border border-border bg-surface-card p-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-primary">{lead.clientName || "Unknown"}</h2>
            <div className="mt-1 flex items-center gap-2">
              <a href={`tel:${lead.clientNumber}`}
                className="flex items-center gap-1 rounded-full bg-surface-raised px-2.5 py-0.5 text-xs font-medium text-secondary hover:bg-brand-50 hover:text-brand-700">
                <Phone className="h-3 w-3" />{lead.clientNumber}
              </a>
              <a href={`https://wa.me/${toWhatsAppNumber(lead.clientNumber) ?? ""}`} target="_blank" rel="noreferrer"
                aria-label="WhatsApp" className="grid h-6 w-6 place-items-center rounded-full bg-success-50 text-success-700 hover:bg-success-100 dark:bg-success-500/10 dark:text-success-500">
                <WAIcon />
              </a>
            </div>
          </div>
          {!readOnly && !identity.isMarketing && (
            <button onClick={onAssign}
              className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-secondary hover:border-brand-700 hover:text-brand-700">
              <UserPlus className="h-3.5 w-3.5" /> Assign
            </button>
          )}
        </div>

        {/* Status */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative">
            {readOnly ? (
              <StatusPill status={lead.status} />
            ) : (
              <button onClick={() => setStatusOpen(v => !v)} className="flex items-center gap-1 text-sm font-medium">
                <StatusPill status={lead.status} />
                <ChevronDown className="h-3 w-3 text-muted" />
              </button>
            )}
            {statusOpen && !readOnly && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setStatusOpen(false)} />
                <div className="absolute left-0 top-full z-20 mt-1 w-36 rounded-xl border border-border bg-surface-card shadow-lg">
                  {LEAD_STATUSES.map((s: LeadStatus) => (
                    <button key={s} onClick={() => { updateLeadStatus(lead.id, s, identity.employeeId, identity.employeeName); setStatusOpen(false); onRefresh(); }}
                      className={cn("w-full px-3 py-2 text-left text-xs hover:bg-surface-raised", s === lead.status && "font-semibold text-brand-700 dark:text-brand-300")}>
                      {s}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          {lead.project && <span className="rounded-full bg-info-50 px-2.5 py-0.5 text-xs font-medium text-info-700 dark:bg-info-500/10 dark:text-info-500">{lead.project}</span>}
        </div>

        {/* Assignee */}
        {lead.assignedToName && (
          <div className="flex items-center gap-2 rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-xs dark:border-warning-700/40 dark:bg-warning-500/5">
            <UserCircle2 className="h-3.5 w-3.5 shrink-0 text-warning-700 dark:text-warning-500" />
            <span className="text-warning-700 dark:text-warning-500 font-medium"><bdi>{lead.assignedToName}</bdi></span>
            {lead.assignedByName && <span className="text-warning-700/60 dark:text-warning-500/60">by {lead.assignedByName}</span>}
            {lead.assignedAt && <span className="ml-auto text-warning-700/60 dark:text-warning-500/60">{fmtDateTime(lead.assignedAt)}</span>}
          </div>
        )}
      </div>

      {/* Lead details */}
      <div className="rounded-2xl border border-border bg-surface-card p-5">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Lead Details</h3>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
              <dd className="mt-0.5 text-sm text-primary">{value}</dd>
            </div>
          ))}
        </dl>
        {lead.notes && (
          <div className="mt-4 border-t border-border pt-3">
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">Notes</dt>
            <dd className="mt-0.5 text-sm text-secondary"><bdi>{lead.notes}</bdi></dd>
          </div>
        )}
      </div>

      {/* Rating */}
      {canSeeRating && (
        <div className="rounded-2xl border border-border bg-surface-card p-5">
          <div className="mb-3 flex items-center gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Lead Rating</h3>
            <StarRating value={avgDisplayStars} />
            {avgDisplayStars > 0 && <span className="text-xs text-muted">{["","Poor","Fair","Good","Very Good","Excellent"][avgDisplayStars]}</span>}
          </div>

          {!readOnly && !hasCurrentUserRated && actions.length > 0 && (
            <div className="mb-3 space-y-2">
              <div className="flex gap-1">
                {[1,2,3,4,5].map(s => (
                  <button key={s} onClick={() => onRatingStars(s)}
                    className={cn("text-xl transition-transform hover:scale-110", s <= ratingStars ? "text-warning-500" : "text-muted/40")}>★</button>
                ))}
              </div>
              <textarea rows={2} value={ratingNote} onChange={e => { onRatingNote(e.target.value); onRatingError(""); }}
                placeholder="Notes for marketing (required)…"
                className={cn("w-full resize-none rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600 dark:bg-slate-800 dark:text-slate-100",
                  ratingError ? "border-danger-500" : "border-border")} />
              {ratingError && <p className="text-xs text-danger-700">{ratingError}</p>}
              <button onClick={onSubmitRating}
                className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800">
                Submit Rating
              </button>
            </div>
          )}
          {hasCurrentUserRated && (
            <div className="flex items-center gap-1.5 rounded-lg border border-success-200 bg-success-50 px-3 py-1.5 text-xs text-success-700 dark:border-success-700/30 dark:bg-success-500/5 dark:text-success-500">
              <Check className="h-3.5 w-3.5" /> Rated
            </div>
          )}

          {ratingNotes.length > 0 && (
            <div className="mt-3 space-y-2 border-t border-border pt-3">
              {ratingNotes.map(note => {
                const { stars, text } = parseLRNote(note.comment);
                return (
                  <div key={note.id} className="flex items-start gap-2 rounded-lg bg-surface-raised p-3">
                    <div className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white", avatarColor(note.createdByName))}>
                      {nameInitials(note.createdByName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium text-primary">{note.createdByName}</span>
                        <div className="flex gap-0.5">{[1,2,3,4,5].map(s => <span key={s} className={cn("text-[10px]", s <= stars ? "text-warning-500" : "text-muted/40")}>★</span>)}</div>
                      </div>
                      <p className="mt-0.5 text-xs text-secondary">{text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Deal state */}
      {!identity.isMarketing && !readOnly && lead.status === "Won" && (
        <div className="rounded-2xl border border-border bg-surface-card p-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Deal</h3>
          {(() => {
            const dealAccess = dealsAccessFor(identity.employeeRole);
            if (dealAccess.canManage && !existingDeal) return (
              <button onClick={onCreateDeal}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-success-300 bg-success-50 py-2.5 text-sm font-medium text-success-700 hover:bg-success-100 dark:border-success-700/40 dark:bg-success-500/5 dark:text-success-500">
                <Handshake className="h-4 w-4" /> Create Deal
              </button>
            );
            if (dealAccess.canSubmitDeal) {
              if (!existingDeal) return (
                <button onClick={onSubmitDeal}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-success-300 bg-success-50 py-2.5 text-sm font-medium text-success-700 hover:bg-success-100 dark:border-success-700/40 dark:bg-success-500/5 dark:text-success-500">
                  <Handshake className="h-4 w-4" /> Submit Deal
                </button>
              );
              if (isBrokerEditable(existingDeal)) return (
                <button onClick={onSubmitDeal}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-warning-300 bg-warning-50 py-2.5 text-sm font-medium text-warning-700 hover:bg-warning-100 dark:border-warning-700/40 dark:bg-warning-500/5 dark:text-warning-500">
                  <Clock className="h-4 w-4" /> Returned — fix &amp; resubmit
                </button>
              );
              if (existingDeal.dealStatus === "Pending approval") return (
                <div className="flex items-center gap-2 rounded-lg border border-info-200 bg-info-50 px-4 py-2.5 text-sm text-info-700 dark:border-info-700/40 dark:bg-info-500/5 dark:text-info-500">
                  <Clock className="h-4 w-4" /> Deal pending review
                </div>
              );
              if (existingDeal.dealStatus !== "Cancelled") return (
                <div className="flex items-center gap-2 rounded-lg border border-success-200 bg-success-50 px-4 py-2.5 text-sm text-success-700 dark:border-success-700/40 dark:bg-success-500/5 dark:text-success-500">
                  <Handshake className="h-4 w-4" /> {existingDeal.dealStatus}
                </div>
              );
            }
            if (existingDeal) return (
              <div className="flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm text-secondary">
                <Star className="h-4 w-4 text-warning-500" /> {existingDeal.dealStatus}
              </div>
            );
            return null;
          })()}
        </div>
      )}

      {/* Linked comms */}
      {!identity.isMarketing && (
        <div className="rounded-2xl border border-border bg-surface-card p-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Client Comms</h3>
          <div className="flex gap-3">
            <div className="flex-1 rounded-lg bg-surface-raised p-3 text-center">
              <p className="text-2xl font-bold text-primary">{linkedReqs.length}</p>
              <p className="text-xs text-muted">Requests</p>
            </div>
            <div className="flex-1 rounded-lg bg-surface-raised p-3 text-center">
              <p className="text-2xl font-bold text-primary">{linkedMtgs.length}</p>
              <p className="text-xs text-muted">Meetings</p>
            </div>
          </div>
          {!readOnly && (
            <div className="mt-3 flex gap-2">
              <button onClick={onLogRequest}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border py-1.5 text-xs font-medium text-secondary hover:border-brand-700 hover:text-brand-700">
                <Plus className="h-3.5 w-3.5" /> Request
              </button>
              <button onClick={onLogMeeting}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border py-1.5 text-xs font-medium text-secondary hover:border-brand-700 hover:text-brand-700">
                <Plus className="h-3.5 w-3.5" /> Meeting
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
