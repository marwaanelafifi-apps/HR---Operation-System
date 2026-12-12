"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useIdentity } from "@/components/identity-context";
import { updateRequestStatus, type OfficeSupplyRequest, type SupplyStatus } from "@/lib/office-supplies-store";
import { SUPPLY_STATUSES, SUPPLY_STATUS_LABEL, itemsSummary, parseSupplyCost, statusNeedsCost } from "@/lib/office-supplies-view";
import { cn } from "@/lib/utils";
import { SupplyStatusPill } from "./supply-pills";

/**
 * Status Select for people with `supplies_manage`. Moving to Done asks for the cost first in a Dialog
 * (required, 0 allowed: Phase 7 A1); every other status saves at once. A request the requester
 * withdrew shows its pill only.
 */
export function StatusControl({ req, onChanged, className }: {
  req: OfficeSupplyRequest;
  onChanged: (msg: string) => void;
  className?: string;
}) {
  const identity = useIdentity();
  const [costOpen, setCostOpen] = useState(false);

  const by = { id: identity.employeeId, name: identity.employeeName };

  function pick(next: SupplyStatus) {
    if (next === req.status) return;
    if (statusNeedsCost(next, req.status)) { setCostOpen(true); return; }
    const res = updateRequestStatus(req.id, next, by);
    onChanged(res.ok ? `${req.employeeName}'s request is now ${SUPPLY_STATUS_LABEL[next].toLowerCase()}.` : res.error);
  }

  if (req.status === "Withdrawn") return <SupplyStatusPill status={req.status} className={className} />;

  return (
    <>
      <Select value={req.status} onValueChange={v => pick(v as SupplyStatus)}>
        <SelectTrigger className={cn("h-11 w-[9.5rem] lg:h-9", className)} aria-label={`Status of ${req.employeeName}'s request (${itemsSummary(req.items)})`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SUPPLY_STATUSES.map(s => <SelectItem key={s} value={s}>{SUPPLY_STATUS_LABEL[s]}</SelectItem>)}
        </SelectContent>
      </Select>
      <CostDialog open={costOpen} onOpenChange={setCostOpen} req={req}
        onDone={cost => {
          const res = updateRequestStatus(req.id, "Done", by, cost);
          if (!res.ok) return res.error;
          onChanged(`${req.employeeName}'s request is done (${cost.toLocaleString("en")} EGP).`);
          return null;
        }} />
    </>
  );
}

/** Asks for the cost before Done (also used to correct the cost of a done request). */
export function CostDialog({ open, onOpenChange, req, onDone, title = "Mark as done", confirmLabel = "Mark done" }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  req: OfficeSupplyRequest;
  /** Returns an error to show, or null when saved. */
  onDone: (cost: number) => string | null;
  title?: string;
  confirmLabel?: string;
}) {
  const [value, setValue] = useState(req.cost != null ? String(req.cost) : "");
  const [error, setError] = useState<string | null>(null);

  function confirm(e: React.FormEvent) {
    e.preventDefault();
    const r = parseSupplyCost(value);
    if (!r.ok) { setError(r.error); return; }
    const err = onDone(r.cost);
    if (err) { setError(err); return; }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={o => { if (!o) setError(null); onOpenChange(o); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{req.employeeName}: {itemsSummary(req.items, 3)}. Enter what it cost; Finance counts this cost in Office Supplies Expenses, and any change is recorded in the audit trail.</DialogDescription>
        </DialogHeader>
        <form onSubmit={confirm} noValidate className="space-y-4">
          <FormField label="Cost (EGP)" htmlFor="supply-cost" required error={error ?? undefined} help="Use 0 if it came from stock.">
            <Input id="supply-cost" inputMode="decimal" autoComplete="off" value={value} autoFocus
              onChange={e => { setValue(e.target.value); setError(null); }} placeholder="e.g. 350" className="tabular-nums"
              aria-invalid={!!error} />
          </FormField>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" className="h-11" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" className="h-11">{confirmLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
