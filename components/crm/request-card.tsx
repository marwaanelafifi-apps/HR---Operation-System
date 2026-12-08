"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Phone, Users } from "lucide-react";
import { WAIcon } from "@/components/ui/wa-icon";
import type { CRMRequest } from "@/lib/crm-store";
import { fmtTimeShort } from "@/lib/format";

/**
 * One client request, expandable to its details. Used by CRM › Client Requests (numbered, the
 * agent's own list) and Team Pipeline › Requests on small screens (`meta` names the agent and day).
 */
export function RequestCard({ req, index, meta }: { req: CRMRequest; index?: number; meta?: string }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-2xl border border-border bg-surface-card">
      <div className="flex items-center gap-3 px-5 py-4">
        <button onClick={() => setExpanded(e => !e)} aria-expanded={expanded} className="flex min-w-0 flex-1 items-center gap-4 text-left transition hover:opacity-80">
          <span className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 sm:grid text-brand-700 dark:bg-brand-900 dark:text-brand-300">
            <Users className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-semibold text-primary">{req.clientName}</p>
              {index !== undefined && (
                <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-700 dark:bg-brand-900 dark:text-brand-300">#{index + 1}</span>
              )}
            </div>
            {meta && <p className="text-xs font-medium text-secondary">{meta}</p>}
            <p className="text-xs text-muted">{req.leadSource} · {req.budget} · {fmtTimeShort(req.submittedAt)}</p>
          </div>
        </button>
        {req.clientNumber && (
          <div className="flex shrink-0 items-center gap-1">
            <a href={`tel:${req.clientNumber}`} aria-label={`Call ${req.clientName}`} className="grid h-8 w-8 place-items-center rounded-full bg-brand-50 text-brand-700 transition hover:bg-brand-100 dark:bg-brand-900 dark:text-brand-300">
              <Phone className="h-3.5 w-3.5" />
            </a>
            <a href={`https://wa.me/${req.clientNumber.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${req.clientName}`} className="grid h-8 w-8 place-items-center rounded-full bg-success-50 text-success-700 transition hover:bg-success-100 dark:bg-emerald-950 dark:text-emerald-300 dark:hover:bg-emerald-900">
              <WAIcon />
            </a>
          </div>
        )}
        <button onClick={() => setExpanded(e => !e)} className="shrink-0 pl-1" tabIndex={-1} aria-hidden="true">
          {expanded ? <ChevronUp className="h-4 w-4 text-muted" /> : <ChevronDown className="h-4 w-4 text-muted" />}
        </button>
      </div>
      {expanded && (
        <div className="border-t border-border px-5 pb-4 pt-3">
          <dl className="grid gap-y-2 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Phone</dt>
              <dd className="mt-0.5 text-sm text-secondary">{req.clientNumber || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Budget</dt>
              <dd className="mt-0.5 text-sm font-semibold text-brand-700 dark:text-brand-300">{req.budget}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Lead Source</dt>
              <dd className="mt-0.5 text-sm text-secondary">{req.leadSource}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Submitted</dt>
              <dd className="mt-0.5 text-sm text-secondary">{fmtTimeShort(req.submittedAt)}</dd>
            </div>
          </dl>
          {req.feedback && (
            <div className="mt-3 rounded-xl bg-surface-raised p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Feedback / Notes</p>
              <p className="mt-1 text-sm text-secondary">{req.feedback}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
