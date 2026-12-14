"use client";

import { Eye, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { fmtEGPFull as fmtEGP, fmtDateGB } from "@/lib/format";
import { StatusPill } from "@/components/ui/status-pill";
import type { DealView } from "@/lib/deals-access";
import { ROLE_LABELS, ROLE_COLORS } from "./helpers";

/** `onDelete` must ask for confirmation (the deals page opens a ConfirmDialog). */
export function DealCard({ deal, onEdit, onDelete, onOpen, attached = false }: {
  deal: DealView; onEdit?: () => void; onDelete?: () => void;
  /** Opens the deal's details (parties and commission split); the only way in on phones. */
  onOpen?: () => void;
  /** A strip (pending approval, manager note) hangs under the card: square bottom corners. */
  attached?: boolean;
}) {

  return (
    <div className={cn("rounded-xl border border-border bg-surface-card p-5", attached && "rounded-b-none")}>
      {/* Top row */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-primary"><bdi>{deal.projectName}</bdi></h3>
            <StatusPill status={deal.dealStatus} />
          </div>
          <p className="mt-0.5 text-sm text-secondary">{deal.developerName}{deal.unitNumber ? ` · Unit ${deal.unitNumber}` : ""}{deal.area ? ` · ${deal.area} m²` : ""}</p>
        </div>
        {onEdit && onDelete && (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={onEdit} aria-label={`Edit deal: ${deal.clientName}, ${deal.projectName}`}><Pencil className="h-4 w-4" aria-hidden /></Button>
          <Button variant="ghost" size="icon" className="text-danger-700 hover:bg-danger-50 dark:text-rose-300 dark:hover:bg-rose-950" onClick={onDelete} aria-label={`Delete deal: ${deal.clientName}, ${deal.projectName}`}><Trash2 className="h-4 w-4" aria-hidden /></Button>
        </div>
        )}
      </div>

      {/* Client + unit price */}
      <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <p className="text-xs font-medium text-muted">Client</p>
          <p className="text-sm font-medium text-primary">{deal.clientName || "—"}</p>
        </div>
        <div>
          <p className="text-xs font-medium text-muted">Unit price</p>
          <p className="text-sm font-semibold text-primary tabular-nums">{fmtEGP(deal.unitPrice)}</p>
        </div>
        {deal.developerCommissionAmount !== null && (
          <div>
            <p className="text-xs font-medium text-muted">Developer commission ({deal.developerCommissionPct}%)</p>
            <p className="text-sm font-semibold text-brand-700 dark:text-brand-300 tabular-nums">{fmtEGP(deal.developerCommissionAmount)}</p>
          </div>
        )}
        {deal.companyNet !== null && (
          <div>
            <p className="text-xs font-medium text-muted">Company net</p>
            <p className={cn("text-sm font-semibold tabular-nums", deal.companyNet >= 0 ? "text-success-700 dark:text-emerald-300" : "text-danger-700 dark:text-rose-300")}>{fmtEGP(deal.companyNet)}</p>
          </div>
        )}
        {deal.developerCommissionAmount === null && deal.myCommission !== null && (
          <div>
            <p className="text-xs font-medium text-muted">Your commission</p>
            <p className="text-sm font-semibold text-brand-700 dark:text-brand-300 tabular-nums">{fmtEGP(deal.myCommission)}</p>
          </div>
        )}
      </div>

      {/* Commission parties */}
      {deal.parties.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {deal.parties.map(p => (
            <div key={p.role} className={cn("rounded-lg px-3 py-1.5 text-xs", ROLE_COLORS[p.role])}>
              <span className="font-semibold">{ROLE_LABELS[p.role]}</span>
              {" · "}{p.employeeName || "—"}
              {p.pct !== null && p.amount !== null && p.pct > 0 && <span className="ml-1.5 opacity-70 tabular-nums">{p.pct}% = {fmtEGP(p.amount)}</span>}
            </div>
          ))}
        </div>
      )}

      {/* Dates + notes */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
        {deal.reservationDate && <span>Reservation: {fmtDateGB(deal.reservationDate)}</span>}
        {deal.contractDate    && <span>Contract: {fmtDateGB(deal.contractDate)}</span>}
        {deal.notes && <span dir="auto" className="truncate max-w-xs italic">&quot;{deal.notes}&quot;</span>}
        {onOpen && (
          <Button size="sm" variant="outline" className="ml-auto h-9" onClick={onOpen} aria-label={`Details: ${deal.clientName}, ${deal.projectName}`}>
            <Eye className="h-3.5 w-3.5" aria-hidden /> Details
          </Button>
        )}
      </div>
    </div>
  );
}
