"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { KIND_LABEL, itemKey, requestSummary, requestWhen, type HRRequestItem } from "@/lib/hr-request-items";

/**
 * Approve several waiting requests at once, with one optional note for all of them. Declining is
 * never done in bulk: each decline needs its own reason.
 */
export function BulkApproveDialog({ items, flagged, onOpenChange, onConfirm }: {
  items: HRRequestItem[] | null;
  /** Item keys to mark (leave overlapping the person's other leave) so HR looks twice. */
  flagged: ReadonlySet<string>;
  onOpenChange: (open: boolean) => void;
  onConfirm: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  useEffect(() => { if (items) setNote(""); }, [items]);
  const n = items?.length ?? 0;
  const flaggedCount = items?.filter(i => flagged.has(itemKey(i))).length ?? 0;

  return (
    <Dialog open={items !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {items && (
          <form onSubmit={e => { e.preventDefault(); onConfirm(note.trim()); }} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Approve {n} request{n === 1 ? "" : "s"}?</DialogTitle>
              <DialogDescription>Each person sees the approval and the note. To decline, open a request on its own: declining needs a reason.</DialogDescription>
            </DialogHeader>
            <ul className="max-h-56 divide-y divide-border overflow-y-auto rounded-md border border-border text-sm">
              {items.map(i => (
                <li key={itemKey(i)} className="px-3 py-2">
                  <span className="font-medium text-primary">{i.data.employeeName}</span>
                  <span className="text-secondary"> · {KIND_LABEL[i.kind]} · {requestSummary(i)}</span>
                  <span className="block text-xs tabular-nums text-muted">{requestWhen(i)}{flagged.has(itemKey(i)) ? " · overlaps their other leave" : ""}</span>
                </li>
              ))}
            </ul>
            {flaggedCount > 0 && (
              <p className="text-sm text-warning-700 dark:text-amber-300">{flaggedCount} of these {flaggedCount === 1 ? "is" : "are"} flagged. Open {flaggedCount === 1 ? "it" : "them"} first if you are not sure.</p>
            )}
            <FormField label="Note (optional)" htmlFor="bulk-note" help="Sent with every approval.">
              <Textarea id="bulk-note" rows={2} value={note} onChange={e => setNote(e.target.value)} dir="auto" />
            </FormField>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit">Approve {n} request{n === 1 ? "" : "s"}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
