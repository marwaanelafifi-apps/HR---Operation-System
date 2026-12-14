"use client";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { StatusPill } from "@/components/ui/status-pill";
import { approvalOutcome, requestKind } from "@/lib/meetings";
import type { VisitRequest } from "@/lib/requests-store";
import { ApprovalActions } from "@/components/meetings/approval-actions";
import { DecisionInfo, KindTag, RequestFacts, outcomePill } from "@/components/meetings/approval-card";

/** Every field of one request, with the same Approve / Decline as its card. */
export function ApprovalDetailsDialog({ req, onClose }: { req: VisitRequest; onClose: () => void }) {
  const pill = outcomePill(req);
  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-lg flex-col gap-0 overflow-hidden p-0">
        <header className="border-b border-border px-5 py-4 pr-12 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <KindTag kind={requestKind(req)} />
            <StatusPill status={pill.label} tone={pill.tone} />
          </div>
          <DialogTitle className="mt-2 text-lg leading-snug"><bdi>{req.projectName}</bdi></DialogTitle>
          <DialogDescription className="mt-1">{req.employeeName} · {req.employeeRole}</DialogDescription>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
          <RequestFacts req={req} full />
          <DecisionInfo req={req} />
        </div>
        {approvalOutcome(req) === "waiting" && (
          <footer className="border-t border-border px-5 py-4 sm:px-6">
            <ApprovalActions req={req} onDone={onClose} />
          </footer>
        )}
      </DialogContent>
    </Dialog>
  );
}
