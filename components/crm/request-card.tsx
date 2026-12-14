"use client";

import { Fragment } from "react";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { ClientContact } from "@/components/meetings/meeting-card";
import type { CRMRequest } from "@/lib/crm-store";
import type { RequestTargetStatus } from "@/lib/client-requests";
import { fmtTimeShort } from "@/lib/format";

/**
 * One client request as a card (below 1024 px). Used by CRM › Client Requests and Team Pipeline ›
 * Requests; `meta` names the salesperson and/or day. Details open in `RequestDetailsSheet`.
 */
export function RequestCard({
  req, meta, status, onOpen,
}: {
  req: CRMRequest;
  meta?: string;
  status?: RequestTargetStatus;
  onOpen: (r: CRMRequest) => void;
}) {
  return (
    <article className="rounded-xl border border-border bg-surface-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-primary"><bdi>{req.clientName}</bdi></h3>
          {meta && <p className="text-sm text-secondary">{meta}</p>}
          <p className="text-sm text-muted">
            {/* Each part stays on one line ("2M EGP", "9:21 PM"); the parts wrap between them. */}
            {[req.leadSource, req.budget, fmtTimeShort(req.submittedAt)].filter(Boolean).map((part, i) => (
              <Fragment key={i}>{i > 0 && " · "}<span className="whitespace-nowrap tabular-nums">{part}</span></Fragment>
            ))}
          </p>
        </div>
        {status && <StatusPill status={status} className="shrink-0" />}
      </div>
      {req.feedback && <p className="mt-2 line-clamp-2 text-sm leading-6 text-secondary" dir="auto">{req.feedback}</p>}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
        {req.clientNumber
          ? <ClientContact name={req.clientName} number={req.clientNumber} showName={false} />
          : <span className="text-sm text-muted">No phone number</span>}
        <Button size="sm" variant="outline" onClick={() => onOpen(req)} aria-label={`Details for ${req.clientName}`}>Details</Button>
      </div>
    </article>
  );
}
