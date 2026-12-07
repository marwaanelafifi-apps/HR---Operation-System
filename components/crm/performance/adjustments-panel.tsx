"use client";

import { Minus, Plus, Scale, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { adjustmentTotals, deleteAdjustment, type CRMAdjustment } from "@/lib/crm-store";
import { fmtWeekdayDate } from "@/lib/format";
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

  return (
    <div className="rounded-2xl border border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-3 border-b border-brand-100 px-5 py-3.5 dark:border-slate-700">
        <Scale className="h-4 w-4 text-slate-400" />
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
        <div className="ml-auto flex items-center gap-4 text-xs">
          <span className="text-slate-400">
            Deductions <span className="font-semibold text-rose-600 dark:text-rose-400">{fmtD(totals.deduction)}</span>
          </span>
          <span className="text-slate-400">
            Bonuses <span className="font-semibold text-emerald-700 dark:text-emerald-400">{fmtD(totals.bonus)}</span>
          </span>
          <span className="rounded-lg bg-brand-25 px-2.5 py-1 dark:bg-slate-800">
            <span className="text-slate-400">Net </span>
            <span className={`font-semibold ${netTone(totals.net)}`}>{netLabel(totals.net)}</span>
          </span>
          {onAdd && (
            <Button size="sm" variant="outline" onClick={onAdd}>
              <Plus className="h-3 w-3" /> Add
            </Button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="px-5 py-5 text-sm text-slate-400">{emptyHint ?? "No deductions or bonuses recorded."}</p>
      ) : (
        <div className="divide-y divide-brand-100 dark:divide-slate-800">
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
                    <span className="text-xs text-slate-400">{fmtWeekdayDate(a.date)}</span>
                  </div>
                  <p className="mt-0.5 text-sm leading-6 text-slate-700 dark:text-slate-200" dir={/[؀-ۿ]/.test(a.note) ? "rtl" : "ltr"}>{a.note}</p>
                  <p className="mt-0.5 text-xs text-slate-400">By {a.createdBy} · {new Date(a.createdAt).toLocaleDateString()}</p>
                </div>
                <button
                  onClick={() => deleteAdjustment(a.id)}
                  aria-label="Delete record"
                  className="mt-0.5 text-slate-300 transition hover:text-rose-500 dark:text-slate-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
