"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { KIND_LABEL, itemKey, requestSummary, requestWhen, type HRRequestItem } from "@/lib/hr-request-items";

/**
 * Approve several waiting requests at once, with one optional note for all of them. Declining is
 * never done in bulk: each decline needs its own reason. Flagged leave (overlapping the person's
 * other leave) starts unticked, so it is approved only on purpose.
 */
export function BulkApproveDialog({ items, flagged, onOpenChange, onConfirm }: {
  items: HRRequestItem[] | null;
  /** Item keys to mark (leave overlapping the person's other leave) so HR looks twice. */
  flagged: ReadonlySet<string>;
  onOpenChange: (open: boolean) => void;
  /** Called with the note and the keys of the items still ticked. */
  onConfirm: (note: string, keys: ReadonlySet<string>) => void;
}) {
  const [note, setNote] = useState("");
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!items) return;
    setNote("");
    setTicked(new Set(items.map(itemKey).filter(k => !flagged.has(k))));
  }, [items, flagged]);
  const n = ticked.size;
  const flaggedCount = items?.filter(i => flagged.has(itemKey(i))).length ?? 0;
  const toggle = (k: string, on: boolean) => setTicked(t => { const next = new Set(t); if (on) next.add(k); else next.delete(k); return next; });

  return (
    <Dialog open={items !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {items && (
          <form onSubmit={e => { e.preventDefault(); if (n > 0) onConfirm(note.trim(), ticked); }} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Approve {items.length} selected request{items.length === 1 ? "" : "s"}?</DialogTitle>
              <DialogDescription>Each person sees the approval and the note. To decline, open a request on its own: declining needs a reason.</DialogDescription>
            </DialogHeader>
            <ul className="max-h-56 divide-y divide-border overflow-y-auto rounded-md border border-border text-sm">
              {items.map(i => {
                const k = itemKey(i);
                const id = `bulk-${k}`;
                return (
                  <li key={k} className="flex items-start gap-3 px-3 py-2">
                    <Checkbox id={id} className="mt-0.5" checked={ticked.has(k)} onCheckedChange={v => toggle(k, v === true)} />
                    <label htmlFor={id} className="min-w-0 cursor-pointer">
                      <span className="font-medium text-primary">{i.data.employeeName}</span>
                      <span className="text-secondary"> · {KIND_LABEL[i.kind]} · {requestSummary(i)}</span>
                      <span className="block text-xs tabular-nums text-muted">{requestWhen(i)}</span>
                      {flagged.has(k) && <span className="block text-xs font-medium text-warning-700 dark:text-amber-300">Overlaps their other leave: unticked, open it to check first</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
            {flaggedCount > 0 && (
              <p className="text-sm text-warning-700 dark:text-amber-300">{flaggedCount} overlapping leave request{flaggedCount === 1 ? " is" : "s are"} left unticked. Tick {flaggedCount === 1 ? "it" : "them"} only if both leaves should stand.</p>
            )}
            <FormField label="Note (optional)" htmlFor="bulk-note" help="Sent with every approval.">
              <Textarea id="bulk-note" rows={2} value={note} onChange={e => setNote(e.target.value)} dir="auto" />
            </FormField>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" disabled={n === 0}>{n === 0 ? "Nothing ticked" : `Approve ${n} request${n === 1 ? "" : "s"}`}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
