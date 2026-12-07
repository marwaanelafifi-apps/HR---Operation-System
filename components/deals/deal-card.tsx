"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtEGPFull as fmtEGP, fmtDateGB } from "@/lib/format";
import { StatusPill } from "@/components/ui/status-pill";
import type { DealView } from "@/lib/deals-access";
import { ROLE_LABELS, ROLE_COLORS } from "./helpers";

export function DealCard({ deal, onEdit, onDelete }: { deal: DealView; onEdit?: () => void; onDelete?: () => void }) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div className="rounded-2xl border border-border bg-surface-card p-5">
      {/* Top row */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-primary">{deal.projectName}</h3>
            <StatusPill status={deal.dealStatus} />
          </div>
          <p className="mt-0.5 text-sm text-secondary">{deal.developerName}{deal.unitNumber ? ` · Unit ${deal.unitNumber}` : ""}{deal.area ? ` · ${deal.area} m²` : ""}</p>
        </div>
        {onEdit && onDelete && (
        <div className="flex items-center gap-1">
          <button onClick={onEdit} aria-label="Edit deal" className="rounded-lg p-1.5 text-muted transition hover:bg-surface-raised hover:text-brand-700"><Pencil className="h-4 w-4" /></button>
          {confirmDelete ? (
            <div className="flex items-center gap-1">
              <button onClick={onDelete} className="rounded px-2 py-1 text-xs bg-danger-500 text-white hover:bg-danger-600">Delete</button>
              <button onClick={() => setConfirmDelete(false)} className="rounded px-2 py-1 text-xs text-muted hover:text-primary">Cancel</button>
            </div>
          ) : (
            <button onClick={() => setConfirmDelete(true)} aria-label="Delete deal" className="rounded-lg p-1.5 text-muted transition hover:bg-surface-raised hover:text-danger-500"><Trash2 className="h-4 w-4" /></button>
          )}
        </div>
        )}
      </div>

      {/* Client + unit price */}
      <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Client</p>
          <p className="text-sm font-medium text-primary">{deal.clientName || "—"}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Unit Price</p>
          <p className="text-sm font-semibold text-primary tabular-nums">{fmtEGP(deal.unitPrice)}</p>
        </div>
        {deal.developerCommissionAmount !== null && (
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Dev. Commission ({deal.developerCommissionPct}%)</p>
            <p className="text-sm font-semibold text-brand-700 dark:text-brand-300 tabular-nums">{fmtEGP(deal.developerCommissionAmount)}</p>
          </div>
        )}
        {deal.companyNet !== null && (
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Company Net</p>
            <p className={cn("text-sm font-semibold tabular-nums", deal.companyNet >= 0 ? "text-success-700 dark:text-success-500" : "text-danger-500")}>{fmtEGP(deal.companyNet)}</p>
          </div>
        )}
        {deal.developerCommissionAmount === null && deal.myCommission !== null && (
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Your Commission</p>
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
        {deal.notes && <span className="truncate max-w-xs italic">&quot;{deal.notes}&quot;</span>}
      </div>
    </div>
  );
}
