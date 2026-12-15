"use client";

import { useState } from "react";
import { Lock, Minus, Plus, Scale, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { adjustmentTotals, deleteAdjustment, type CRMAdjustment } from "@/lib/crm-store";
import { fmtDateGB, fmtWeekdayDate } from "@/lib/format";
import { closedReason } from "@/lib/payroll-store";
import { fmtD, fmtDays, netTone, netLabel } from "./helpers";

export function AdjustmentsPanel({
  items, title, onAdd, emptyHint,
}: {
  items: CRMAdjustment[];
  title: string;
  onAdd?: () => void;
  emptyHint?: string;
}) {
  const totals = adjustmentTotals(items);
  const [toDelete, setToDelete] = useState<CRMAdjustment | null>(null);
  // A closed payroll month refuses the delete (Phase 6e rule 8): say so instead of failing silently.
  const [refused, setRefused] = useState("");

  return (
    <div className="rounded-2xl border border-border bg-surface-card">
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-3.5">
        <Scale className="h-4 w-4 text-muted" />
        <h3 className="text-sm font-semibold text-primary">{title}</h3>
        <div className="ml-auto flex items-center gap-4 text-xs">
          <span className="text-muted">
            Deductions <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">{fmtD(totals.deduction)}</span>
          </span>
          <span className="text-muted">
            Bonuses <span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">{fmtD(totals.bonus)}</span>
          </span>
          <span className="rounded-lg bg-brand-25 px-2.5 py-1 dark:bg-slate-800">
            <span className="text-muted">Net </span>
            <span className={`font-semibold tabular-nums ${netTone(totals.net)}`}>{netLabel(totals.net)}</span>
          </span>
          {onAdd && (
            <Button size="sm" variant="outline" onClick={onAdd}>
              <Plus className="h-3 w-3" /> Add
            </Button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="px-5 py-5 text-sm text-muted">{emptyHint ?? "No deductions or bonuses recorded."}</p>
      ) : (
        <div className="divide-y divide-border">
          {items.map(a => {
            const isBonus = a.kind === "bonus";
            return (
              <div key={a.id} className="flex items-start gap-3 px-5 py-3.5">
                <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${isBonus ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400"}`}>
                  {isBonus ? <Plus className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-sm font-semibold ${isBonus ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                      {isBonus ? "Bonus" : "Deduction"} · {fmtDays(a.days)}
                    </span>
                    <span className="text-xs text-muted">{fmtWeekdayDate(a.date)}</span>
                  </div>
                  <p className="mt-0.5 text-sm leading-6 text-primary" dir={/[\u0600-\u06FF]/.test(a.note) ? "rtl" : "ltr"}><bdi>{a.note}</bdi></p>
                  <p className="mt-0.5 text-xs text-muted">By {a.createdBy} · {fmtDateGB(a.createdAt)}</p>
                </div>
                {closedReason(a.date) ? (
                  <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted" title={closedReason(a.date) ?? undefined}>
                    <Lock className="h-3.5 w-3.5" aria-hidden /> Payroll closed
                  </span>
                ) : (
                <button
                  onClick={() => setToDelete(a)}
                  aria-label={`Delete ${isBonus ? "bonus" : "deduction"} for ${a.employeeName}, ${fmtWeekdayDate(a.date)}`}
                  className="mt-0.5 text-muted transition hover:text-rose-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {refused && <p role="status" className="border-t border-border px-5 py-3 text-sm text-danger-700 dark:text-rose-300">{refused}</p>}
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => { if (!open) setToDelete(null); }}
        title={toDelete?.kind === "bonus" ? "Delete this bonus?" : "Delete this deduction?"}
        description={toDelete ? `${toDelete.employeeName} · ${fmtDays(toDelete.days)} · ${fmtWeekdayDate(toDelete.date)}. It stops counting in Attendance, Finance and Daily Tasks. This cannot be undone.` : undefined}
        confirmLabel="Delete"
        onConfirm={() => {
          if (!toDelete) return;
          setRefused(deleteAdjustment(toDelete.id) ? "" : closedReason(toDelete.date) ?? "This entry could not be deleted.");
        }}
      />
    </div>
  );
}
