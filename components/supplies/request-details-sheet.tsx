"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { deleteRequest, type OfficeSupplyRequest } from "@/lib/office-supplies-store";
import { itemsSummary } from "@/lib/office-supplies-view";
import { fmtDateGB, fmtEGPFull, fmtTimeShort } from "@/lib/format";
import { StatusControl } from "./status-control";
import { SupplyStatusPill, UrgencyChip } from "./supply-pills";

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm text-primary">{children}</dd>
    </div>
  );
}

/** One request: items in full, who asked and when, status (editable with supplies_manage), cost, delete. */
export function RequestDetailsSheet({ req, onOpenChange, canManage, canViewCost, showRequester, onChanged }: {
  req: OfficeSupplyRequest | null;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
  canViewCost: boolean;
  showRequester: boolean;
  onChanged: (msg: string) => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <Sheet open={req !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        {req && (
          <>
            <SheetHeader>
              <SheetTitle>Supply request</SheetTitle>
              <SheetDescription>{itemsSummary(req.items, 3)}</SheetDescription>
            </SheetHeader>
            <dl className="mt-5 grid grid-cols-2 gap-4">
              {showRequester && <Fact label="Requested by">{req.employeeName}<span className="block text-xs text-muted">{req.employeeRole}</span></Fact>}
              <Fact label="Sent">{fmtDateGB(req.createdAt)}<span className="block text-xs tabular-nums text-muted">{fmtTimeShort(req.createdAt)}</span></Fact>
              <Fact label="Urgency"><UrgencyChip urgency={req.urgency} /></Fact>
              <Fact label="Status">
                {canManage ? <StatusControl req={req} onChanged={onChanged} className="mt-1" /> : <SupplyStatusPill status={req.status} />}
              </Fact>
              {canViewCost && <Fact label="Cost"><span className="tabular-nums">{req.cost != null ? fmtEGPFull(req.cost) : "Not entered"}</span></Fact>}
              {req.updatedByName && <Fact label="Last updated">{req.updatedByName}<span className="block text-xs text-muted">{fmtDateGB(req.updatedAt)}, {fmtTimeShort(req.updatedAt)}</span></Fact>}
            </dl>

            <h3 className="mt-6 text-sm font-semibold text-primary">Items ({req.items.length})</h3>
            <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
              {req.items.map((it, i) => (
                <li key={i} className="flex items-start justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-primary" dir="auto">{it.name}</p>
                    {it.notes && <p className="mt-0.5 text-xs text-secondary" dir="auto">{it.notes}</p>}
                  </div>
                  <span className="shrink-0 text-sm tabular-nums text-secondary">× {it.quantity || "1"}</span>
                </li>
              ))}
            </ul>

            {req.adminNote && (
              <>
                <h3 className="mt-6 text-sm font-semibold text-primary">Note from the office team</h3>
                <p className="mt-1 text-sm text-secondary" dir="auto">{req.adminNote}</p>
              </>
            )}

            {canManage && (
              <div className="mt-8 border-t border-border pt-4">
                <Button variant="outline" className="h-11 text-danger-700 hover:bg-danger-50 dark:text-rose-300 dark:hover:bg-rose-950" onClick={() => setConfirmDelete(true)}>
                  <Trash2 className="h-4 w-4" aria-hidden /> Delete request
                </Button>
              </div>
            )}
            <ConfirmDialog
              open={confirmDelete}
              onOpenChange={setConfirmDelete}
              title="Delete this request?"
              description={`${req.employeeName}'s request (${itemsSummary(req.items)}) is removed for everyone${req.cost != null ? `, and its ${fmtEGPFull(req.cost)} leaves Finance's supply expenses` : ""}. This cannot be undone.`}
              confirmLabel="Delete"
              onConfirm={() => { deleteRequest(req.id); onOpenChange(false); onChanged(`${req.employeeName}'s request was deleted.`); }}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
