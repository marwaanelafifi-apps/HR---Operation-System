"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ClientContact } from "@/components/meetings/meeting-card";
import type { CRMRequest } from "@/lib/crm-store";
import { fmtTimeShort, fmtWeekdayDateYear } from "@/lib/format";

/** Team Pipeline › Requests: the full client request. */
export function RequestDetailsDialog({ req, onClose }: { req: CRMRequest; onClose: () => void }) {
  const rows: [string, string][] = [
    ["Sales agent", req.employeeName],
    ["Lead source", req.leadSource || "—"],
    ["Budget", req.budget || "—"],
    ["Date", fmtWeekdayDateYear(req.date)],
    ["Submitted", fmtTimeShort(req.submittedAt)],
  ];
  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] max-w-lg flex-col gap-0 overflow-hidden p-0">
        <header className="border-b border-border px-5 py-4 pr-12 sm:px-6">
          <DialogTitle className="text-lg leading-snug">{req.clientName}</DialogTitle>
          <DialogDescription className="mt-1">Client request · {fmtWeekdayDateYear(req.date)}</DialogDescription>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-primary">Client</h3>
            {req.clientNumber
              ? <ClientContact name={req.clientName} number={req.clientNumber} size="sm" />
              : <p className="text-sm text-muted">No phone number on file</p>}
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-primary">Request</h3>
            <dl className="space-y-1.5 text-sm">
              {rows.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[7.5rem_1fr] gap-3">
                  <dt className="text-muted">{k}</dt>
                  <dd className="min-w-0 break-words text-primary">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          {req.feedback && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-primary">Feedback</h3>
              <p className="rounded-md bg-brand-25 px-3 py-2.5 text-sm leading-6 text-primary dark:bg-slate-800">{req.feedback}</p>
            </section>
          )}
        </div>

        <footer className="flex justify-end border-t border-border px-5 py-4 sm:px-6">
          <Button variant="outline" onClick={onClose}>Done</Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
