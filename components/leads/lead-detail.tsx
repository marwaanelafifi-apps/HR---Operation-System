"use client";

import { useEffect, useState } from "react";
import { Check, ChevronDown, ChevronLeft, Clock, Handshake, MoreVertical, Phone, Plus, Star, Trash2, UserCircle2, UserPlus, X } from "lucide-react";
import { CATEGORY_DOT } from "@/lib/category-palette";
import { WAIcon } from "@/components/ui/wa-icon";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Lead, LeadAction, LeadNote, LeadsIdentity, LeadStatus,
  STATUS_COLORS, ACTION_COLORS, LEAD_STATUSES,
  updateLead, updateLeadStatus, deleteLead, addReply, addLeadNote, deleteLeadNote,
  getLeadActions, loadLeadNotes, loadStageChanges,
  type StageChange,
} from "@/lib/leads-store";
import { loadCRMRequests, type CRMRequest } from "@/lib/crm-store";
import { loadRequests, type VisitRequest } from "@/lib/requests-store";
import { hasPermission } from "@/lib/permissions-store";
import { isLeadsReadOnly } from "@/lib/access";
import { fmtDateGB, nameInitials, toWhatsAppNumber } from "@/lib/format";
import { dealsAccessFor } from "@/lib/deals-access";
import { getDealByLeadId, isBrokerEditable } from "@/lib/deals-store";
import { CreateDealFromLead, SubmitDealFromLead } from "@/components/deals-workspace";
import { StarRating } from "./star-rating";
import { AssignModal } from "./assign-dialog";
import { LeadForm } from "./lead-form";
import { LogRequestModal, LogMeetingModal } from "./note-composer";
import { AddActionModal } from "./action-composer";
import { fmtDateTime, avatarColor, isLRNote, parseLRNote } from "./helpers";

type DetailTab = "info" | "comments" | "timeline" | "feedback" | "linked";

function TimelineItem({ date, label, desc, color }: { date: string; label: string; desc: string; color: string }) {
  return (
    <div className="relative mb-6 last:mb-0">
      <div className={cn("absolute -left-[31px] top-1 h-3 w-3 rounded-full ring-2 ring-white dark:ring-slate-900", color)} />
      <p className="text-xs text-slate-400">{fmtDateTime(date)}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-800 dark:text-slate-100">{label}</p>
      <p className="text-xs text-slate-500">{desc}</p>
    </div>
  );
}

export function StatTile({ label, value, sub, accent }: { label: string; value: string | number; sub?: string; accent?: "emerald" | "amber" | "rose" | "sky" }) {
  const bar: Record<string, string> = {
    emerald: "bg-emerald-500", amber: "bg-amber-400", rose: "bg-rose-400", sky: "bg-sky-400",
  };
  return (
    <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
      {accent && <div className={cn("mb-3 h-1 w-8 rounded-full", bar[accent])} />}
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
      <p className="mt-1.5 text-3xl font-bold text-slate-800 dark:text-slate-100">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
    </div>
  );
}

export function LeadDetail({ lead, identity, onBack, onRefresh }: {
  lead: Lead; identity: LeadsIdentity; onBack: () => void; onRefresh: () => void;
}) {
  const [tab, setTab]           = useState<DetailTab>(identity.isMarketing ? "feedback" : "info");
  const [actions, setActions]           = useState<LeadAction[]>([]);
  const [stageChanges, setStageChanges] = useState<StageChange[]>([]);
  const [linkedReqs, setLinkedReqs] = useState<CRMRequest[]>([]);
  const [linkedMtgs, setLinkedMtgs] = useState<VisitRequest[]>([]);
  const [showAction, setShowAction]           = useState(false);
  const [showAssign, setShowAssign]           = useState(false);
  const [showEdit, setShowEdit]               = useState(false);
  const [showLogRequest, setShowLogRequest]   = useState(false);
  const [showLogMeeting, setShowLogMeeting]   = useState(false);
  const [showCreateDeal, setShowCreateDeal]   = useState(false);
  const [showSubmitDeal, setShowSubmitDeal]   = useState(false);
  const [replyTo, setReplyTo]       = useState<string | null>(null);
  const [replyText, setReplyText]   = useState("");
  const [noteText, setNoteText]     = useState("");
  const [notes, setNotes]           = useState<LeadNote[]>([]);
  const [menuOpen, setMenuOpen]     = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [ratingStars, setRatingStars] = useState(0);
  const [ratingNote, setRatingNote]   = useState("");
  const [ratingError, setRatingError] = useState("");

  useEffect(() => {
    setActions(getLeadActions(lead.id));
    setStageChanges(loadStageChanges(lead.id));
    setNotes(loadLeadNotes(lead.id));
    setLinkedReqs(loadCRMRequests().filter(r => r.leadId === lead.id));
    setLinkedMtgs(loadRequests().visits.filter(v => v.leadId === lead.id));
  }, [lead.id]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showAction) { setShowAction(false); return; }
      if (showAssign) { setShowAssign(false); return; }
      if (showEdit) { setShowEdit(false); return; }
      if (showLogRequest) { setShowLogRequest(false); return; }
      if (showLogMeeting) { setShowLogMeeting(false); return; }
      if (showCreateDeal) { setShowCreateDeal(false); return; }
      if (showSubmitDeal) { setShowSubmitDeal(false); return; }
      if (replyTo) { setReplyTo(null); return; }
      if (menuOpen) { setMenuOpen(false); return; }
      if (statusOpen) { setStatusOpen(false); return; }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [showAction, showAssign, showEdit, showLogRequest, showLogMeeting, showCreateDeal, showSubmitDeal, replyTo, menuOpen, statusOpen]);

  function refresh() {
    setActions(getLeadActions(lead.id));
    setStageChanges(loadStageChanges(lead.id));
    setNotes(loadLeadNotes(lead.id));
    setLinkedReqs(loadCRMRequests().filter(r => r.leadId === lead.id));
    setLinkedMtgs(loadRequests().visits.filter(v => v.leadId === lead.id));
    onRefresh();
  }

  function submitReply(actionId: string) {
    if (!replyText.trim()) return;
    addReply(actionId, { comment: replyText.trim(), createdById: identity.employeeId, createdByName: identity.employeeName });
    setReplyText(""); setReplyTo(null); refresh();
  }

  function submitNote() {
    if (!noteText.trim()) return;
    addLeadNote({ leadId: lead.id, comment: noteText.trim(), createdById: identity.employeeId, createdByName: identity.employeeName });
    if (lead.assignmentUrgent) updateLead(lead.id, { assignmentUrgent: undefined, assignmentViewed: undefined });
    setNoteText(""); refresh();
  }

  const linkedCount = linkedReqs.length + linkedMtgs.length;

  const myRatingNote = notes.find(n => isLRNote(n.comment) && n.createdById === identity.employeeId);
  const readOnly = isLeadsReadOnly(identity.employeeRole);
  const hasCurrentUserRated = !!myRatingNote;

  const myRatingNoteId = myRatingNote?.id ?? null;
  useEffect(() => {
    if (myRatingNote) {
      const { stars, text } = parseLRNote(myRatingNote.comment);
      if (stars > 0) setRatingStars(stars);
      if (text) setRatingNote(text);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myRatingNoteId]);

  const lrStarNotes = notes.filter(n => isLRNote(n.comment) && parseLRNote(n.comment).stars > 0);
  const avgDisplayStars = lrStarNotes.length > 0
    ? Math.round(lrStarNotes.reduce((s, n) => s + parseLRNote(n.comment).stars, 0) / lrStarNotes.length)
    : (lead.starRating || 0);

  const canSeeLeadControl = !identity.isMarketing;
  const canSeeRating      = hasPermission(identity.employeeRole, "view_lead_rating");
  const canSeeTimeline    = hasPermission(identity.employeeRole, "view_lead_timeline");

  const allTabs = [
    { key: "info"     as DetailTab, label: "Lead Info",          alert: false, hidden: !canSeeLeadControl },
    { key: "comments" as DetailTab, label: "Comments",           alert: false, hidden: !canSeeLeadControl },
    { key: "linked"   as DetailTab, label: `Requests & Meetings${linkedCount > 0 ? ` (${linkedCount})` : ""}`, alert: false, hidden: !canSeeLeadControl },
    { key: "feedback" as DetailTab, label: "Lead Rating",        alert: canSeeRating && actions.length > 0 && !hasCurrentUserRated, hidden: !canSeeRating },
    { key: "timeline" as DetailTab, label: "Timeline Log",       alert: false, hidden: !canSeeTimeline },
  ];
  const tabs = allTabs.filter(t => !t.hidden);

  return (
    <div>
      {/* header */}
      <div className="mb-4 rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <button onClick={onBack} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">{lead.clientName || "Unknown"}</h2>
                <a href={`tel:${lead.clientNumber}`} onClick={e => e.stopPropagation()}
                  className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 hover:bg-brand-50 hover:text-brand-700 dark:bg-slate-700 dark:text-slate-300">
                  <Phone className="h-3 w-3" />{lead.clientNumber}
                </a>
                <a href={`https://wa.me/${toWhatsAppNumber(lead.clientNumber) ?? ""}`} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}
                  aria-label="Open WhatsApp chat"
                  className="grid h-6 w-6 place-items-center rounded-full bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400">
                  <WAIcon />
                </a>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <div className="relative">
                  {readOnly ? (
                    <span className={cn("flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold", STATUS_COLORS[lead.status])}>{lead.status}</span>
                  ) : (
                  <button onClick={() => setStatusOpen(!statusOpen)}
                    className={cn("flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold", STATUS_COLORS[lead.status])}>
                    {lead.status} <ChevronDown className="h-3 w-3" />
                  </button>
                  )}
                  {statusOpen && !readOnly && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setStatusOpen(false)} />
                      <div className="absolute left-0 top-full z-20 mt-1 w-36 rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-800">
                        {LEAD_STATUSES.map((s: LeadStatus) => (
                          <button key={s} onClick={() => { updateLeadStatus(lead.id, s, identity.employeeId, identity.employeeName); onRefresh(); setStatusOpen(false); }}
                            className={cn("w-full px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-700", s === lead.status && "font-semibold text-brand-700 dark:text-brand-300")}>
                            {s}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                {lead.project && <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-medium text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">{lead.project}</span>}
                {lead.assignedToName && (
                  <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    <UserCircle2 className="h-3 w-3" />{lead.assignedToName}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!identity.isMarketing && !readOnly && (
              <>
                <button onClick={() => setShowAssign(true)}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                  <UserPlus className="h-4 w-4" /> Assign
                </button>
                {lead.status === "Won" && dealsAccessFor(identity.employeeRole).canManage && !getDealByLeadId(lead.id) && (
                  <button onClick={() => setShowCreateDeal(true)}
                    className="flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 dark:hover:bg-emerald-900/50">
                    <Handshake className="h-4 w-4" /> Create Deal
                  </button>
                )}
                {lead.status === "Won" && dealsAccessFor(identity.employeeRole).canSubmitDeal && (() => {
                  const existing = getDealByLeadId(lead.id);
                  if (!existing) {
                    return (
                      <button onClick={() => setShowSubmitDeal(true)}
                        className="flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 dark:hover:bg-emerald-900/50">
                        <Handshake className="h-4 w-4" /> Submit Deal
                      </button>
                    );
                  }
                  if (isBrokerEditable(existing)) {
                    return (
                      <button onClick={() => setShowSubmitDeal(true)}
                        className="flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-700 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-400 dark:hover:bg-amber-900/50">
                        <Clock className="h-4 w-4" /> Returned — fix &amp; resubmit
                      </button>
                    );
                  }
                  if (existing.dealStatus === "Pending approval") {
                    return (
                      <span className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-700 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                        <Clock className="h-4 w-4" /> Deal pending review
                      </span>
                    );
                  }
                  return null;
                })()}
                <button onClick={() => setShowAction(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-brand-800">
                  <Plus className="h-4 w-4" /> Add Action
                </button>
              </>
            )}

            <div className="relative">
              <button onClick={() => setMenuOpen(!menuOpen)}
                className={cn("rounded-lg p-2 transition", menuOpen ? "bg-brand-700 text-white" : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700")}>
                <MoreVertical className="h-4 w-4" />
              </button>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 top-full z-20 mt-1 w-44 rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
                    {hasPermission(identity.employeeRole, "manage_all_leads") && !readOnly && (
                    <button onClick={() => { setShowEdit(true); setMenuOpen(false); }}
                      className="w-full px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700">
                      Edit Lead
                    </button>
                    )}
                    <button onClick={() => { setTab("info"); setMenuOpen(false); }}
                      className="w-full px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700">
                      Lead Info
                    </button>
                    {!readOnly && (<>
                    <button onClick={() => { setShowLogRequest(true); setMenuOpen(false); }}
                      className="w-full px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700">
                      Log Request
                    </button>
                    <button onClick={() => { setShowLogMeeting(true); setMenuOpen(false); }}
                      className="w-full px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700">
                      Log Meeting
                    </button>
                    </>)}
                    <button onClick={() => { setTab("feedback"); setMenuOpen(false); }}
                      className="w-full px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700">
                      Sales Feedback
                    </button>
                    <button onClick={() => { setTab("timeline"); setMenuOpen(false); }}
                      className="w-full px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700">
                      Timeline Log
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-700/60">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Lead Rating</p>
          <StarRating value={avgDisplayStars} />
          {avgDisplayStars > 0 && (
            <span className="text-xs text-slate-400 dark:text-slate-500">{["","Poor","Fair","Good","Very Good","Excellent"][avgDisplayStars]}</span>
          )}
          {avgDisplayStars === 0 && <span className="text-xs text-slate-300 dark:text-slate-600 italic">Not rated yet</span>}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-x-6 gap-y-3 sm:grid-cols-6">
          {[
            ...(identity.isFullAccess || identity.isMarketing ? [{ label: "Created", value: fmtDateGB(lead.createdAt?.slice(0, 10) || lead.leadDate), clickable: false }] : []),
            { label: "Interest",        value: lead.interestType || "—", clickable: false },
            { label: "Unit Type",       value: lead.unitType || "—", clickable: false },
            { label: "Channel",         value: lead.channel || "—", clickable: false },
            { label: "Last Action",     value: lead.lastActionType || "—", clickable: !hasCurrentUserRated && actions.length > 0 },
            { label: "Marketing Agent", value: lead.marketingTeamMember || lead.submittedByName || "—", clickable: false },
          ].map(f => (
            <div key={f.label} onClick={f.clickable ? () => setTab("feedback") : undefined}
              className={f.clickable ? "cursor-pointer group" : ""}>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{f.label}</p>
              <p className={cn("mt-0.5 truncate text-xs font-medium text-slate-700 dark:text-slate-200", f.clickable && "group-hover:text-brand-700 group-hover:underline dark:group-hover:text-brand-300")}>
                {f.value}
                {f.clickable && <span className="ml-1 text-amber-500">·</span>}
              </p>
            </div>
          ))}
        </div>

        {actions.length > 0 && !hasCurrentUserRated && (
          <button onClick={() => setTab("feedback")}
            className="mt-3 flex w-full items-center justify-between rounded-lg border border-brand-100 bg-brand-25 px-4 py-2.5 text-left transition hover:border-brand-700/40 hover:bg-brand-50 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:bg-slate-800">
            <span className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Star className="h-3.5 w-3.5 text-amber-400" />
              Your rating helps marketing improve lead quality — one rating per salesperson
            </span>
            <span className="text-xs font-semibold text-brand-700 dark:text-brand-300">Rate now →</span>
          </button>
        )}
      </div>

      {/* tabs */}
      <div className="mb-4 flex gap-0.5 overflow-x-auto border-b border-slate-200 dark:border-slate-700 [scrollbar-width:none]">
        {tabs.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={cn("relative shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition",
              tab === t.key
                ? "border-brand-700 text-brand-700 dark:border-brand-300 dark:text-brand-300"
                : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300")}>
            {t.label}
            {t.alert && <span className="absolute right-1.5 top-2 h-1.5 w-1.5 rounded-full bg-amber-400" />}
          </button>
        ))}
      </div>

      {tab === "info" && (
        <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <h3 className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-100">Lead Details</h3>
          {lead.assignedToName && lead.assignedAt && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-700/50 dark:bg-amber-900/15">
              <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-amber-400">
                <UserPlus className="h-3.5 w-3.5 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">Lead Assigned</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {lead.assignedToName}
                  <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                    by {lead.assignedByName || "—"}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">{fmtDateTime(lead.assignedAt)}</p>
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-x-8 gap-y-4 text-sm">
            {([
              ["Lead Name", lead.clientName || "Unknown"],
              ["Mobile", lead.clientNumber],
              ["Channel", lead.channel],
              ["Status", lead.status],
              ...(identity.isFullAccess || identity.isMarketing ? [["Creation Date", fmtDateTime(lead.createdAt)] as [string, string]] : []),
              ["Interest", lead.interestType],
              ["Unit Type", lead.unitType || "—"],
              ["Budget", lead.budget || "—"],
              ["Project", lead.project || "—"],
              ["Marketing Agent", lead.submittedByName],
              ["Source", lead.source || "—"],
              ["Interest Details", lead.interestDetails || "—"],
            ] as [string, string][]).map(([label, value]) => (
              <div key={label}>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</span>
                <p className="mt-0.5 text-sm text-slate-700 dark:text-slate-200">{value}</p>
              </div>
            ))}
          </div>
          {lead.notes && (
            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-700">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Notes</span>
              <p className="mt-0.5 text-sm text-slate-700 dark:text-slate-200">{lead.notes}</p>
            </div>
          )}
        </div>
      )}

      {tab === "feedback" && (() => {
        const ratingNotes = notes.filter(n => isLRNote(n.comment));
        function submitRating() {
          if (readOnly) return;
          if (ratingStars === 0) { setRatingError("Please select a star rating"); return; }
          if (!ratingNote.trim()) { setRatingError("Please add a note explaining the lead quality"); return; }
          if (myRatingNote) deleteLeadNote(myRatingNote.id);
          addLeadNote({ leadId: lead.id, comment: `[LR:${ratingStars}]${ratingNote.trim()}`, createdById: identity.employeeId, createdByName: identity.employeeName });
          setRatingError(""); refresh(); onRefresh();
        }
        return (
          <div className="space-y-4">
            <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
              {hasCurrentUserRated && (
                <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 dark:border-emerald-700/50 dark:bg-emerald-900/20">
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">Your rating is submitted. Update it below if needed.</p>
                </div>
              )}
              <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-100">Lead Quality Rating</h3>
              <p className="mb-4 text-xs text-slate-400">Help marketing improve by rating the quality of this lead. One rating per salesperson.</p>
              <div className="mb-4">
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Quality Score</p>
                <div className="flex gap-1">
                  {[1,2,3,4,5].map(s => (
                    <button key={s} onClick={() => setRatingStars(s)}
                      className={cn("text-2xl transition-transform hover:scale-110", s <= ratingStars ? "text-amber-400" : "text-slate-200 dark:text-slate-700")}>
                      ★
                    </button>
                  ))}
                  {ratingStars > 0 && (
                    <span className="ml-2 self-center text-xs text-slate-400">
                      {["","Poor","Fair","Good","Very Good","Excellent"][ratingStars]}
                    </span>
                  )}
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Notes for Marketing <span className="text-rose-500">*</span>
                </label>
                <textarea rows={3} value={ratingNote}
                  onChange={e => { setRatingNote(e.target.value); setRatingError(""); }}
                  placeholder="e.g. Lead had incorrect budget, real requirement was different from initial info…"
                  className={cn("w-full resize-none rounded-xl border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700/30 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500",
                    ratingError ? "border-rose-400" : "border-slate-200 dark:border-slate-700")} />
                {ratingError && <p className="mt-1 text-xs text-rose-500">{ratingError}</p>}
              </div>
              <div className="mt-3 flex justify-end">
                <button onClick={submitRating} disabled={readOnly}
                  className="rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800">
                  {hasCurrentUserRated ? "Update Rating" : "Submit Rating"}
                </button>
              </div>
            </div>
            {ratingNotes.length > 0 && (
              <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">Rating History</h3>
                <div className="flex flex-col gap-3">
                  {ratingNotes.map(note => (
                    <div key={note.id} className="group flex items-start gap-3 rounded-xl bg-brand-25 p-4 dark:bg-slate-800/50">
                      <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white", avatarColor(note.createdByName))}>
                        {nameInitials(note.createdByName)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{note.createdByName}</span>
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">Lead Rating</span>
                        </div>
                        {(() => { const { stars, text } = parseLRNote(note.comment); return (<>
                          {stars > 0 && <div className="mt-1 flex gap-0.5">{[1,2,3,4,5].map(s => <span key={s} className={cn("text-sm", s <= stars ? "text-amber-400" : "text-slate-200 dark:text-slate-700")}>★</span>)}</div>}
                          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{text}</p>
                        </>); })()}
                        <p className="mt-1.5 text-[11px] text-slate-400">{fmtDateTime(note.createdAt)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {tab === "comments" && (
        <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <h3 className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-100">
            {`${actions.length + notes.filter(n => !isLRNote(n.comment)).length} ${actions.length + notes.filter(n => !isLRNote(n.comment)).length === 1 ? "entry" : "entries"}`}
          </h3>

          {!readOnly && (
            <div className="mb-5 flex items-start gap-3">
              <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white mt-0.5", avatarColor(identity.employeeName))}>
                {nameInitials(identity.employeeName)}
              </div>
              <div className="flex-1">
                <textarea
                  value={noteText}
                  onChange={e => setNoteText(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submitNote(); }}
                  rows={2}
                  placeholder="Add a comment… (Ctrl+Enter to post)"
                  className="w-full resize-none rounded-xl border border-brand-100 bg-brand-25 px-3 py-2 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-700/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:placeholder-slate-500"
                />
                {noteText.trim() && (
                  <div className="mt-1.5 flex justify-end gap-2">
                    <button onClick={() => setNoteText("")} className="rounded-lg px-3 py-1 text-xs text-slate-400 hover:text-slate-600">Cancel</button>
                    <Button size="sm" onClick={submitNote} className="bg-brand-700 hover:bg-brand-800 text-white">Post</Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {notes.filter(n => !isLRNote(n.comment)).length > 0 && (
            <div className="mb-4 flex flex-col gap-3">
              {notes.filter(n => !isLRNote(n.comment)).map(note => (
                <div key={note.id} className="group flex items-start gap-3 rounded-xl border border-brand-100 bg-white p-4 transition-colors hover:bg-brand-25 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800/50">
                  <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white", avatarColor(note.createdByName))}>
                    {nameInitials(note.createdByName)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{note.createdByName}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-700 dark:text-slate-400">Note</span>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">{note.comment}</p>
                    <p className="mt-1.5 text-[11px] text-slate-400">{fmtDateTime(note.createdAt)}</p>
                  </div>
                  {note.createdById === identity.employeeId && (
                    <button onClick={() => { deleteLeadNote(note.id); refresh(); }}
                      className="shrink-0 rounded p-1 text-slate-200 opacity-0 group-hover:opacity-100 hover:text-rose-400 transition-all dark:text-slate-700">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {notes.filter(n => !isLRNote(n.comment)).length > 0 && actions.length > 0 && (
            <div className="mb-4 flex items-center gap-3">
              <div className="flex-1 border-t border-brand-100 dark:border-slate-700" />
              <span className="text-[11px] font-medium text-slate-400">Actions</span>
              <div className="flex-1 border-t border-brand-100 dark:border-slate-700" />
            </div>
          )}

          {actions.length === 0 && notes.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">No comments or actions yet.</p>
          ) : actions.length === 0 ? null : (
            <div className="flex flex-col gap-3">
              {actions.map(action => (
                <div key={action.id} className="rounded-xl border border-brand-100 bg-white p-4 transition-colors hover:bg-brand-25 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800/50">
                  <div className="flex items-start gap-3">
                    <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white", avatarColor(action.createdByName))}>
                      {nameInitials(action.createdByName)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-slate-800 dark:text-slate-100">{action.createdByName}</span>
                        {lead.project && <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300")}>{lead.project}</span>}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", ACTION_COLORS[action.actionType])}>{action.actionType}</span>
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", action.answered ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-rose-50 text-rose-500 dark:bg-rose-900/30 dark:text-rose-400")}>
                          {action.answered ? "✓ Answered" : "No Response"}
                        </span>
                      </div>
                      {action.comment && (
                        <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-0.5">Comment</p>
                          <p className="text-sm text-slate-700 dark:text-slate-300">{action.comment}</p>
                        </div>
                      )}
                      <p className="mt-2 text-[11px] text-slate-400">
                        Next action: <span className="text-slate-500 dark:text-slate-400">{fmtDateTime(action.stageDate)}</span>
                        <span className="mx-1.5">·</span>
                        Logged: <span className="text-slate-500 dark:text-slate-400">{fmtDateTime(action.createdAt)}</span>
                      </p>
                    </div>
                    {!readOnly && <button onClick={() => { setReplyTo(replyTo === action.id ? null : action.id); setReplyText(""); }}
                      className="flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                      ↩ Reply
                    </button>}
                  </div>

                  {action.replies.length > 0 && (
                    <div className="ml-12 mt-3 flex flex-col gap-2 border-l-2 border-brand-100 pl-4 dark:border-slate-700">
                      {action.replies.map(r => (
                        <div key={r.id} className="flex items-start gap-2.5 rounded-xl bg-brand-25 p-3 dark:bg-slate-800/50">
                          <div className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white", avatarColor(r.createdByName))}>
                            {nameInitials(r.createdByName)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{r.createdByName}</span>
                              {lead.project && <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">{lead.project}</span>}
                              <span className="ml-auto text-[10px] text-slate-400">{fmtDateTime(r.createdAt)}</span>
                            </div>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{r.comment}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {replyTo === action.id && (
                    <div className="ml-12 mt-3 flex gap-2">
                      <input value={replyText} onChange={e => setReplyText(e.target.value)}
                        placeholder="Write a reply…" onKeyDown={e => { if (e.key === "Enter") submitReply(action.id); }}
                        className="flex-1 rounded-xl border border-brand-100 bg-brand-25 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
                      <Button size="sm" onClick={() => submitReply(action.id)} className="bg-brand-700 hover:bg-brand-800 text-white">Reply</Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "timeline" && (() => {
        type TEvent =
          | { kind: "created"; ts: string }
          | { kind: "assigned"; ts: string }
          | { kind: "stage"; ts: string; sc: StageChange }
          | { kind: "action"; ts: string; a: LeadAction };
        const events: TEvent[] = ([
          { kind: "created" as const, ts: lead.createdAt },
          ...(lead.assignedAt ? [{ kind: "assigned" as const, ts: lead.assignedAt }] : []),
          ...stageChanges.map(sc => ({ kind: "stage" as const, ts: sc.changedAt, sc })),
          ...actions.map(a => ({ kind: "action" as const, ts: a.createdAt, a })),
        ] as TEvent[]).sort((x, y) => x.ts.localeCompare(y.ts));

        return (
          <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
            <h3 className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-100">Timeline Log · {events.length} events</h3>
            <div className="relative border-l-2 border-slate-200 pl-6 dark:border-slate-700">
              {events.map((ev, idx) => {
                if (ev.kind === "created") return (
                  <TimelineItem key={`cr-${idx}`} date={ev.ts} label="Lead created"
                    desc={`by ${lead.submittedByName} · ${lead.channel}`} color={CATEGORY_DOT.blue} />
                );
                if (ev.kind === "assigned") return (
                  <TimelineItem key={`as-${idx}`} date={ev.ts} label="Lead assigned"
                    desc={`to ${lead.assignedToName ?? "—"} by ${lead.assignedByName ?? "—"}`} color={CATEGORY_DOT.amber} />
                );
                if (ev.kind === "stage") return (
                  <TimelineItem key={ev.sc.id} date={ev.ts}
                    label={`Status: ${ev.sc.fromStatus} → ${ev.sc.toStatus}`}
                    desc={`changed by ${ev.sc.changedByName}`} color={CATEGORY_DOT.teal} />
                );
                return (
                  <TimelineItem key={ev.a.id} date={ev.ts} label={ev.a.actionType}
                    desc={`${ev.a.createdByName}: "${ev.a.comment.slice(0, 70)}${ev.a.comment.length > 70 ? "…" : ""}"`}
                    color={ev.a.answered ? CATEGORY_DOT.green : CATEGORY_DOT.rose} />
                );
              })}
            </div>
          </div>
        );
      })()}

      {tab === "linked" && (
        <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <div className="mb-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Client Requests ({linkedReqs.length})</h3>
              {!readOnly && (
              <button onClick={() => setShowLogRequest(true)}
                className="flex items-center gap-1 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-800">
                <Plus className="h-3.5 w-3.5" /> Log Request
              </button>)}
            </div>
            {linkedReqs.length === 0 ? (
              <p className="rounded-xl bg-slate-50 py-6 text-center text-sm text-slate-400 dark:bg-slate-800/40">No requests logged for this lead yet.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {linkedReqs.map(r => (
                  <div key={r.id} className="rounded-xl border border-slate-100 p-4 dark:border-slate-700">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{r.clientName}</p>
                        <p className="text-xs text-slate-400">{r.date} · by {r.employeeName}</p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-700 dark:text-slate-300">{r.leadSource}</span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">Budget: <span className="font-medium">{r.budget}</span></p>
                    {r.feedback && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{r.feedback}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Meetings ({linkedMtgs.length})</h3>
              {!readOnly && (
              <button onClick={() => setShowLogMeeting(true)}
                className="flex items-center gap-1 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-800">
                <Plus className="h-3.5 w-3.5" /> Schedule Meeting
              </button>)}
            </div>
            {linkedMtgs.length === 0 ? (
              <p className="rounded-xl bg-slate-50 py-6 text-center text-sm text-slate-400 dark:bg-slate-800/40">No meetings scheduled for this lead yet.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {linkedMtgs.map(v => (
                  <div key={v.id} className="rounded-xl border border-slate-100 p-4 dark:border-slate-700">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{v.projectName || v.clientName}</p>
                        <p className="text-xs text-slate-400">{v.date}{v.time ? ` · ${v.time}` : ""} · {v.zone}</p>
                      </div>
                      <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium",
                        v.status === "approved" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                        : v.status === "rejected" ? "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400"
                        : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400")}>
                        {v.status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{v.meetingLocation}</p>
                    {v.notes && <p className="mt-1 text-xs text-slate-400 italic">{v.notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {showAction      && <AddActionModal lead={lead} identity={identity} onDone={refresh} onClose={() => setShowAction(false)} onFirstAction={() => setTab("feedback")} />}
      {showAssign      && <AssignModal lead={lead} identity={identity} onDone={refresh} onClose={() => setShowAssign(false)} />}
      {showEdit        && <LeadForm identity={identity} editLead={lead} onSave={() => { refresh(); setShowEdit(false); }} onClose={() => setShowEdit(false)} />}
      {showLogRequest  && <LogRequestModal lead={lead} identity={identity} onDone={refresh} onClose={() => setShowLogRequest(false)} />}
      {showLogMeeting  && <LogMeetingModal lead={lead} identity={identity} onDone={refresh} onClose={() => setShowLogMeeting(false)} />}
      {showCreateDeal  && <CreateDealFromLead lead={lead} onSave={() => { refresh(); onRefresh(); setShowCreateDeal(false); }} onClose={() => setShowCreateDeal(false)} />}
      {showSubmitDeal  && <SubmitDealFromLead lead={lead} identity={identity} onSave={() => { refresh(); onRefresh(); setShowSubmitDeal(false); }} onClose={() => setShowSubmitDeal(false)} />}
    </div>
  );
}
