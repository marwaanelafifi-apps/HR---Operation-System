"use client";

import { CATEGORY_DOT } from "@/lib/category-palette";
import { friendlyDate } from "@/lib/format";
import { STATUS_HUE, groupByStatus, localDayOf, yearsLabel } from "@/lib/recruitment";
import { cn } from "@/lib/utils";
import type { JobApplication } from "@/lib/job-applications-store";
import { CandidatePhoto, DueChipPill } from "./shared";
import { ScreeningStars } from "./screening-stars";

/**
 * Board view for scanning the pipeline: one column per status, in pipeline order. Read-only
 * (status changes go through the application's own actions, which keep their rules).
 * The board scrolls sideways inside its own frame; the page does not.
 */
export function ApplicationsBoard({ apps, onOpen }: { apps: JobApplication[]; onOpen: (app: JobApplication) => void }) {
  const columns = groupByStatus(apps);
  return (
    <div className="relative overflow-x-auto rounded-lg border border-border bg-brand-25 p-2 dark:bg-slate-900" tabIndex={0} aria-label="Applications by status">
      <div className="flex min-w-max gap-2">
        {columns.map(col => (
          <section key={col.status} aria-labelledby={`col-${col.status}`} className="flex w-56 shrink-0 flex-col rounded-md bg-surface-card p-2 shadow-sm">
            <h2 id={`col-${col.status}`} className="flex items-center gap-2 px-1 pb-2 text-sm font-semibold text-primary">
              <span aria-hidden className={cn("h-2 w-2 rounded-full", CATEGORY_DOT[STATUS_HUE[col.status]])} />
              {col.status}
              <span className="ml-auto tabular-nums text-muted"><span className="sr-only">: </span>{col.apps.length}<span className="sr-only"> {col.apps.length === 1 ? "application" : "applications"}</span></span>
            </h2>
            {col.apps.length === 0 ? (
              <p className="rounded border border-dashed border-border px-2 py-4 text-center text-xs text-muted">None</p>
            ) : (
              <ul className="space-y-2">
                {col.apps.map(app => (
                  <li key={app.id} className="rounded border border-border bg-surface-card">
                    <button type="button" onClick={() => onOpen(app)} className="flex w-full items-start gap-2 rounded p-2 text-left hover:bg-brand-25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:hover:bg-slate-800">
                      <CandidatePhoto app={app} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-primary"><bdi>{app.fullName}</bdi></span>
                        <span className="block truncate text-xs text-secondary">{app.jobTitle}</span>
                        <span className="block text-xs text-muted">{yearsLabel(app.yearsOfExperience)} · {friendlyDate(localDayOf(app.submittedAt))}</span>
                        <DueChipPill app={app} className="mt-1" />
                      </span>
                    </button>
                    <div className="border-t border-border px-2 py-1.5">
                      <ScreeningStars appId={app.id} applicant={app.fullName} score={app.screeningScore} decision={app.screeningDecision} readOnly />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
