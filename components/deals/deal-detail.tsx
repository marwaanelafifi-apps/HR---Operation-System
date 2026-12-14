"use client";

import { Sheet, SheetContent } from "@/components/ui/sheet";
import { StatusPill } from "@/components/ui/status-pill";
import { cn } from "@/lib/utils";
import { fmtEGPFull as fmtEGP, fmtDateGB } from "@/lib/format";
import type { Deal, DealStatus } from "@/lib/deals-store";
import type { DealView } from "@/lib/deals-access";
import { ROLE_LABELS, ROLE_COLORS } from "./helpers";

const DEAL_STAGES: DealStatus[] = ["Pending approval", "Reservation", "Contract", "Paid"];

interface DealDetailSheetProps {
  deal: DealView;
  rawDeal: Deal;
  open: boolean;
  onClose: () => void;
}

export function DealDetailSheet({ deal, rawDeal, open, onClose }: DealDetailSheetProps) {
  const currentStageIdx = DEAL_STAGES.indexOf(deal.dealStatus as DealStatus);
  const isCancelled = deal.dealStatus === "Cancelled";

  return (
    <Sheet open={open} onOpenChange={v => { if (!v) onClose(); }}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
        {/* Header */}
        <div className="mb-5 pr-6">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-primary"><bdi>{deal.projectName}</bdi></h2>
            <StatusPill status={deal.dealStatus} />
          </div>
          <p className="mt-1 text-sm text-secondary">{deal.developerName}{deal.unitNumber ? ` · Unit ${deal.unitNumber}` : ""}{deal.area ? ` · ${deal.area} m²` : ""}</p>
        </div>

        {/* Status timeline */}
        {!isCancelled && (
          <div className="mb-6 rounded-2xl border border-border bg-surface-raised p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Progress</h3>
            <div className="relative flex items-center justify-between">
              <div className="absolute inset-x-0 top-[14px] h-0.5 bg-border" />
              {DEAL_STAGES.map((stage, idx) => {
                const done    = currentStageIdx >= idx;
                const current = currentStageIdx === idx;
                return (
                  <div key={stage} className="relative flex flex-col items-center gap-1.5" style={{ flex: 1, maxWidth: "25%" }}>
                    <div className={cn("relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2",
                      done ? "border-brand-700 bg-brand-700" : "border-border bg-surface-card")}>
                      {done && <span className="text-[10px] font-bold text-white">{idx + 1}</span>}
                    </div>
                    <span className={cn("text-center text-[9px] font-medium leading-tight",
                      current ? "text-brand-700 dark:text-brand-300" : done ? "text-secondary" : "text-muted")}>
                      {stage}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Return note */}
        {deal.returnNote && (
          <div className="mb-4 rounded-xl border border-warning-200 bg-warning-50 p-4 dark:border-warning-700/40 dark:bg-warning-500/5">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-warning-700 dark:text-warning-500">Manager Note</p>
            <p className="text-sm text-warning-700 dark:text-warning-400">{deal.returnNote}</p>
            {rawDeal.returnedAt && <p className="mt-1.5 text-[10px] text-warning-700/60">{fmtDateGB(rawDeal.returnedAt?.slice(0, 10))} by {rawDeal.returnedByName}</p>}
          </div>
        )}

        {/* Return history */}
        {rawDeal.returnHistory && rawDeal.returnHistory.length > 0 && (
          <div className="mb-4 rounded-xl border border-border p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Return History</p>
            <div className="space-y-2">
              {rawDeal.returnHistory.map((h, i) => (
                <div key={i} className="rounded-lg bg-surface-raised p-3">
                  <p className="text-xs text-secondary"><bdi>{h.note}</bdi></p>
                  <p className="mt-1 text-[10px] text-muted">{fmtDateGB(h.returnedAt?.slice(0, 10))} by {h.returnedByName}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Deal summary */}
        <div className="mb-4 rounded-2xl border border-border bg-surface-card p-5">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Deal Summary</h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {[
              ["Client", deal.clientName || "—"],
              ["Unit Type", deal.unitType || "—"],
              ["Unit Number", deal.unitNumber || "—"],
              ["Area", deal.area ? `${deal.area} m²` : "—"],
              ["Unit Price", fmtEGP(deal.unitPrice)],
              ...(deal.reservationDate ? [["Reservation", fmtDateGB(deal.reservationDate)]] : []),
              ...(deal.contractDate ? [["Contract", fmtDateGB(deal.contractDate)]] : []),
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
                <dd className="mt-0.5 font-medium text-primary tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {deal.notes && (
            <div className="mt-4 border-t border-border pt-3">
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">Notes</dt>
              <dd className="mt-0.5 text-sm text-secondary"><bdi>{deal.notes}</bdi></dd>
            </div>
          )}
        </div>

        {/* Commission breakdown */}
        {deal.developerCommissionAmount !== null && (
          <div className="rounded-2xl border border-border bg-surface-card p-5">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Commission Breakdown</h3>

            <div className="mb-3 flex items-center justify-between rounded-lg bg-brand-50 px-4 py-2.5 dark:bg-brand-950/30">
              <span className="text-sm font-medium text-brand-700 dark:text-brand-300">Developer Commission ({deal.developerCommissionPct}%)</span>
              <span className="text-sm font-bold text-brand-700 tabular-nums dark:text-brand-300">{fmtEGP(deal.developerCommissionAmount)}</span>
            </div>

            {deal.parties.length > 0 && (
              <div className="mb-3 space-y-2">
                {deal.parties.map(p => (
                  <div key={p.role} className={cn("flex items-center justify-between rounded-lg px-4 py-2.5", ROLE_COLORS[p.role])}>
                    <div>
                      <span className="text-xs font-semibold">{ROLE_LABELS[p.role]}</span>
                      <span className="ml-2 text-xs opacity-70"><bdi>{p.employeeName}</bdi></span>
                    </div>
                    {p.pct !== null && p.amount !== null ? (
                      <span className="text-xs font-semibold tabular-nums">{p.pct}% = {fmtEGP(p.amount)}</span>
                    ) : (
                      <span className="text-xs text-muted italic">hidden</span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {deal.companyNet !== null && (
              <div className={cn("flex items-center justify-between rounded-lg border px-4 py-2.5", deal.companyNet >= 0 ? "border-success-200 bg-success-50 dark:border-success-700/30 dark:bg-success-500/5" : "border-danger-200 bg-danger-50 dark:border-danger-700/30 dark:bg-danger-500/5")}>
                <span className={cn("text-sm font-semibold", deal.companyNet >= 0 ? "text-success-700 dark:text-success-500" : "text-danger-700 dark:text-danger-400")}>Company Net</span>
                <span className={cn("text-sm font-bold tabular-nums", deal.companyNet >= 0 ? "text-success-700 dark:text-success-500" : "text-danger-700 dark:text-danger-400")}>{fmtEGP(deal.companyNet)}</span>
              </div>
            )}

            {deal.myCommission !== null && deal.developerCommissionAmount === null && (
              <div className="flex items-center justify-between rounded-lg border border-brand-200 bg-brand-50 px-4 py-2.5 dark:border-brand-700/30 dark:bg-brand-950/30">
                <span className="text-sm font-semibold text-brand-700 dark:text-brand-300">Your Commission</span>
                <span className="text-sm font-bold text-brand-700 tabular-nums dark:text-brand-300">{fmtEGP(deal.myCommission)}</span>
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
