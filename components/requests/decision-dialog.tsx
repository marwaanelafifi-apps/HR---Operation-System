"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { KIND_LABEL, decisionNoteError, requestSummary, requestWhen, type HRRequestItem } from "@/lib/hr-request-items";

export type Decision = "approved" | "rejected";

/** Approve (optional note) or decline (reason required, the employee reads it). */
export function DecisionDialog({ item, decision, onOpenChange, onConfirm }: {
  item: HRRequestItem | null;
  decision: Decision;
  onOpenChange: (open: boolean) => void;
  onConfirm: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  useEffect(() => { if (item) { setNote(""); setTried(false); } }, [item, decision]);
  const error = tried ? decisionNoteError(decision, note) : undefined;
  const declining = decision === "rejected";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (decisionNoteError(decision, note)) return;
    onConfirm(note.trim());
  }

  return (
    <Dialog open={item !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {item && (
          <form onSubmit={submit} noValidate className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{declining ? "Decline" : "Approve"} {item.data.employeeName}&apos;s {KIND_LABEL[item.kind].toLowerCase()} request?</DialogTitle>
              <DialogDescription>{requestSummary(item)} · {requestWhen(item)}</DialogDescription>
            </DialogHeader>
            <FormField label={declining ? "Reason" : "Note (optional)"} htmlFor="decision-note" required={declining} error={error}
              help={declining ? "The employee sees this with the decision." : "The employee sees it with the decision."}>
              <Textarea id="decision-note" rows={3} value={note} onChange={e => setNote(e.target.value)} dir="auto" autoFocus />
            </FormField>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" variant={declining ? "destructive" : "default"}>{declining ? "Decline request" : "Approve request"}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
