"use client";

import { useState } from "react";
import { Plus, Trash2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useIdentity } from "@/components/identity-context";
import { submitRequest, type SupplyItem } from "@/lib/office-supplies-store";
import { EMPTY_ITEM, validateSupplyItems, type ItemErrors } from "@/lib/office-supplies-view";
import { cn } from "@/lib/utils";

/** New supply request: item rows (name, quantity, notes), urgency, and what is missing named on submit. */
export function RequestFormDialog({ open, onOpenChange, onSubmitted }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitted: (summary: string) => void;
}) {
  const identity = useIdentity();
  const [items, setItems] = useState<SupplyItem[]>([{ ...EMPTY_ITEM }]);
  const [urgency, setUrgency] = useState<"Normal" | "Urgent">("Normal");
  const [rowErrors, setRowErrors] = useState<ItemErrors[]>([]);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setItems([{ ...EMPTY_ITEM }]); setUrgency("Normal"); setRowErrors([]); setError(null);
  }

  function update(i: number, field: keyof SupplyItem, value: string) {
    setItems(p => p.map((it, idx) => (idx === i ? { ...it, [field]: value } : it)));
    setRowErrors(p => p.map((e, idx) => (idx === i ? {} : e)));
  }

  function addRow() {
    setItems(p => [...p, { ...EMPTY_ITEM }]);
    // Focus the new row's name once it renders.
    window.setTimeout(() => document.getElementById(`supply-item-${items.length}-name`)?.focus(), 0);
  }

  function removeRow(i: number) {
    setItems(p => p.filter((_, idx) => idx !== i));
    setRowErrors(p => p.filter((_, idx) => idx !== i));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = validateSupplyItems(items);
    setRowErrors(v.rowErrors);
    setError(v.error);
    if (v.error) return;
    submitRequest(identity.employeeId, identity.employeeName, identity.employeeRole, v.items, urgency);
    onSubmitted(`${v.items.length} item${v.items.length === 1 ? "" : "s"}${urgency === "Urgent" ? ", urgent" : ""}`);
    reset();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={o => { if (!o) reset(); onOpenChange(o); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>New supply request</DialogTitle>
          <DialogDescription>List what you need. The office team updates the status as they order and hand it over.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-5">
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-primary">Urgency</legend>
            <div role="radiogroup" aria-label="Urgency" className="grid grid-cols-2 gap-2">
              {(["Normal", "Urgent"] as const).map(u => (
                <button key={u} type="button" role="radio" aria-checked={urgency === u} onClick={() => setUrgency(u)}
                  className={cn(
                    "flex min-h-11 flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2",
                    urgency === u
                      ? u === "Urgent" ? "border-danger-500 bg-danger-50 dark:bg-rose-950" : "border-brand-700 bg-brand-50 dark:bg-brand-950"
                      : "border-border hover:border-brand-600",
                  )}>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
                    {u === "Urgent" && <Zap className="h-3.5 w-3.5 text-danger-700 dark:text-rose-300" aria-hidden />}{u}
                  </span>
                  <span className="text-xs text-muted">{u === "Urgent" ? "Needed today or work stops" : "Next regular order"}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-medium text-primary">Items</legend>
            {items.map((it, i) => {
              const e = rowErrors[i] ?? {};
              return (
                <div key={i} className="rounded-lg border border-border p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <label htmlFor={`supply-item-${i}-name`} className="text-xs font-medium text-secondary">Item {i + 1}</label>
                      <Input id={`supply-item-${i}-name`} value={it.name} onChange={ev => update(i, "name", ev.target.value)}
                        placeholder="e.g. A4 paper" aria-invalid={!!e.name} aria-describedby={e.name ? `supply-item-${i}-name-err` : undefined}
                        className="mt-1" />
                      {e.name && <p id={`supply-item-${i}-name-err`} className="mt-1 text-xs text-danger-700 dark:text-rose-300"><bdi>{e.name}</bdi></p>}
                    </div>
                    <div className="w-24 shrink-0">
                      <label htmlFor={`supply-item-${i}-qty`} className="text-xs font-medium text-secondary">Quantity</label>
                      <Input id={`supply-item-${i}-qty`} value={it.quantity} onChange={ev => update(i, "quantity", ev.target.value)}
                        inputMode="text" aria-invalid={!!e.quantity} aria-describedby={e.quantity ? `supply-item-${i}-qty-err` : undefined}
                        className="mt-1 tabular-nums" />
                      {e.quantity && <p id={`supply-item-${i}-qty-err`} className="mt-1 text-xs text-danger-700 dark:text-rose-300">{e.quantity}</p>}
                    </div>
                    {items.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" className="mt-5 h-11 w-11 shrink-0 text-muted hover:text-danger-700"
                        onClick={() => removeRow(i)} aria-label={`Remove item ${i + 1}${it.name ? ` (${it.name})` : ""}`}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                  <label htmlFor={`supply-item-${i}-notes`} className="mt-2 block text-xs font-medium text-secondary">Notes <span className="font-normal text-muted">(optional)</span></label>
                  <Input id={`supply-item-${i}-notes`} value={it.notes} onChange={ev => update(i, "notes", ev.target.value)}
                    placeholder="Brand, size, colour…" className="mt-1" />
                </div>
              );
            })}
            <Button type="button" variant="outline" onClick={addRow} className="h-11 w-full sm:w-auto">
              <Plus className="h-4 w-4" aria-hidden /> Add another item
            </Button>
          </fieldset>

          {error && <p role="alert" className="rounded-md bg-danger-50 px-3 py-2 text-sm text-danger-700 dark:bg-rose-950 dark:text-rose-300">{error}</p>}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" className="h-11" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" className="h-11">Send request</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
