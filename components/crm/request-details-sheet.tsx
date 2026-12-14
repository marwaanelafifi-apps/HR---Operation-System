"use client";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { StatusPill } from "@/components/ui/status-pill";
import { ClientContact } from "@/components/meetings/meeting-card";
import type { CRMRequest } from "@/lib/crm-store";
import type { RequestTargetStatus } from "@/lib/client-requests";
import { fmtTimeShort, fmtWeekdayDateYear } from "@/lib/format";

/**
 * One client request in a side Sheet. Used by CRM › Client Requests and Team Pipeline › Requests.
 * `status` is the person's day against the daily requests target, with `dayCount` / `target`.
 */
export function RequestDetailsSheet({
  req, status, dayCount, target, onClose,
}: {
  req: CRMRequest | null;
  status?: RequestTargetStatus;
  dayCount?: number;
  target?: number;
  onClose: () => void;
}) {
  return (
    <Sheet open={req !== null} onOpenChange={o => { if (!o) onClose(); }}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        {req && (
          <>
            <header className="border-b border-border px-5 py-4 pr-12 sm:px-6">
              <SheetTitle className="text-lg font-semibold leading-snug text-primary"><bdi>{req.clientName}</bdi></SheetTitle>
              <SheetDescription className="mt-1 text-sm text-secondary">Client request · {fmtWeekdayDateYear(req.date)}</SheetDescription>
            </header>

            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-primary">Client</h3>
                {req.clientNumber
                  ? <ClientContact name={req.clientName} number={req.clientNumber} />
                  : <p className="text-sm text-muted">No phone number on file</p>}
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-primary">Request</h3>
                <dl className="space-y-2 text-sm">
                  {([
                    ["Salesperson", req.employeeName],
                    ["Lead source", req.leadSource || "—"],
                    ["Budget", req.budget || "—"],
                    ["Date", fmtWeekdayDateYear(req.date)],
                    ["Logged at", fmtTimeShort(req.submittedAt)],
                  ] as const).map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[7.5rem_1fr] gap-3">
                      <dt className="text-muted">{k}</dt>
                      <dd className="min-w-0 break-words text-primary">{v}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              {status && (
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold text-primary">Daily target</h3>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-secondary">
                    <StatusPill status={status} />
                    {dayCount !== undefined && target !== undefined && (
                      <span className="tabular-nums">{dayCount} of {target} requests that day</span>
                    )}
                  </div>
                </section>
              )}

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-primary">Feedback</h3>
                {req.feedback
                  ? <p dir="auto" className="whitespace-pre-line rounded-md bg-brand-25 px-3 py-2.5 text-sm leading-6 text-primary dark:bg-slate-800 text-start">{req.feedback}</p>
                  : <p className="text-sm text-muted">No feedback recorded</p>}
              </section>
            </div>

            <footer className="flex justify-end border-t border-border px-5 py-4 sm:px-6">
              <Button variant="outline" onClick={onClose}>Done</Button>
            </footer>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
