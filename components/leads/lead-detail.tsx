"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Lead, LeadAction, LeadNote, LeadsIdentity,
  addLeadNote, deleteLeadNote,
  getLeadActions, loadLeadNotes, loadStageChanges,
  type StageChange,
} from "@/lib/leads-store";
import { loadCRMRequests } from "@/lib/crm-store";
import { loadRequests } from "@/lib/requests-store";
import { hasPermission } from "@/lib/permissions-store";
import { isLeadsReadOnly } from "@/lib/access";
import { CreateDealFromLead, SubmitDealFromLead } from "@/components/deals-workspace";
import { AssignModal } from "./assign-dialog";
import { LeadForm } from "./lead-form";
import { LogRequestModal, LogMeetingModal } from "./note-composer";
import { AddActionModal } from "./action-composer";
import { LeadInfoPanel } from "./lead-info-panel";
import { LeadTimeline } from "./lead-timeline";
import { isLRNote, parseLRNote } from "./helpers";

export function LeadDetail({ lead, identity, onBack, onRefresh }: {
  lead: Lead; identity: LeadsIdentity; onBack: () => void; onRefresh: () => void;
}) {
  const [actions, setActions]           = useState<LeadAction[]>([]);
  const [stageChanges, setStageChanges] = useState<StageChange[]>([]);
  const [notes, setNotes]               = useState<LeadNote[]>([]);
  const [linkedReqs, setLinkedReqs]     = useState(() => loadCRMRequests().filter(r => r.leadId === lead.id));
  const [linkedMtgs, setLinkedMtgs]     = useState(() => loadRequests().visits.filter(v => v.leadId === lead.id));
  const [showAction, setShowAction]         = useState(false);
  const [showAssign, setShowAssign]         = useState(false);
  const [showEdit, setShowEdit]             = useState(false);
  const [showLogRequest, setShowLogRequest] = useState(false);
  const [showLogMeeting, setShowLogMeeting] = useState(false);
  const [showCreateDeal, setShowCreateDeal] = useState(false);
  const [showSubmitDeal, setShowSubmitDeal] = useState(false);
  const [ratingStars, setRatingStars]       = useState(0);
  const [ratingNote, setRatingNote]         = useState("");
  const [ratingError, setRatingError]       = useState("");

  useEffect(() => { refresh(); }, [lead.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showAction) { setShowAction(false); return; }
      if (showAssign) { setShowAssign(false); return; }
      if (showEdit) { setShowEdit(false); return; }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [showAction, showAssign, showEdit]);

  function refresh() {
    setActions(getLeadActions(lead.id));
    setStageChanges(loadStageChanges(lead.id));
    setNotes(loadLeadNotes(lead.id));
    setLinkedReqs(loadCRMRequests().filter(r => r.leadId === lead.id));
    setLinkedMtgs(loadRequests().visits.filter(v => v.leadId === lead.id));
    onRefresh();
  }

  const readOnly         = isLeadsReadOnly(identity.employeeRole);
  const myRatingNote     = notes.find(n => isLRNote(n.comment) && n.createdById === identity.employeeId);
  const hasCurrentUserRated = !!myRatingNote;
  const myRatingNoteId   = myRatingNote?.id ?? null;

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

  function submitRating() {
    if (readOnly) return;
    if (ratingStars === 0) { setRatingError("Please select a star rating"); return; }
    if (!ratingNote.trim()) { setRatingError("Please add a note explaining the lead quality"); return; }
    if (myRatingNote) deleteLeadNote(myRatingNote.id);
    addLeadNote({ leadId: lead.id, comment: `[LR:${ratingStars}]${ratingNote.trim()}`, createdById: identity.employeeId, createdByName: identity.employeeName });
    setRatingError(""); refresh();
  }

  return (
    <div>
      {/* Top bar */}
      <div className="mb-5 flex items-center gap-3">
        <button onClick={onBack}
          className="rounded-lg border border-border p-1.5 text-muted hover:border-brand-700 hover:text-brand-700">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-base font-bold text-primary">{lead.clientName || "Unknown"}</h1>
          </div>
        </div>
        {hasPermission(identity.employeeRole, "manage_all_leads") && !readOnly && (
          <Button variant="outline" size="sm" onClick={() => setShowEdit(true)}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Button>
        )}
      </div>

      {/* Two-column layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[340px_1fr]">
        {/* Left — info panel */}
        <LeadInfoPanel
          lead={lead}
          identity={identity}
          actions={actions}
          notes={notes}
          linkedReqs={linkedReqs}
          linkedMtgs={linkedMtgs}
          avgDisplayStars={avgDisplayStars}
          hasCurrentUserRated={hasCurrentUserRated}
          ratingStars={ratingStars}
          ratingNote={ratingNote}
          ratingError={ratingError}
          onRatingStars={setRatingStars}
          onRatingNote={setRatingNote}
          onRatingError={setRatingError}
          onSubmitRating={submitRating}
          onAssign={() => setShowAssign(true)}
          onCreateDeal={() => setShowCreateDeal(true)}
          onSubmitDeal={() => setShowSubmitDeal(true)}
          onLogRequest={() => setShowLogRequest(true)}
          onLogMeeting={() => setShowLogMeeting(true)}
          onRefresh={refresh}
        />

        {/* Right — timeline */}
        <LeadTimeline
          lead={lead}
          identity={identity}
          actions={actions}
          notes={notes}
          stageChanges={stageChanges}
          onAddAction={() => setShowAction(true)}
          onRefresh={refresh}
        />
      </div>

      {/* Modals */}
      {showAction      && <AddActionModal lead={lead} identity={identity} onDone={refresh} onClose={() => setShowAction(false)} onFirstAction={() => {}} />}
      {showAssign      && <AssignModal lead={lead} identity={identity} onDone={refresh} onClose={() => setShowAssign(false)} />}
      {showEdit        && <LeadForm identity={identity} editLead={lead} onSave={() => { refresh(); setShowEdit(false); }} onClose={() => setShowEdit(false)} />}
      {showLogRequest  && <LogRequestModal lead={lead} identity={identity} onDone={refresh} onClose={() => setShowLogRequest(false)} />}
      {showLogMeeting  && <LogMeetingModal lead={lead} identity={identity} onDone={refresh} onClose={() => setShowLogMeeting(false)} />}
      {showCreateDeal  && <CreateDealFromLead lead={lead} onSave={() => { refresh(); onRefresh(); setShowCreateDeal(false); }} onClose={() => setShowCreateDeal(false)} />}
      {showSubmitDeal  && <SubmitDealFromLead lead={lead} identity={identity} onSave={() => { refresh(); onRefresh(); setShowSubmitDeal(false); }} onClose={() => setShowSubmitDeal(false)} />}
    </div>
  );
}
