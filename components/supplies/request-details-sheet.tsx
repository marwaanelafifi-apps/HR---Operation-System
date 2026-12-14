"use client";

import { useEffect, useState } from "react";
import { Pencil, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useIdentity } from "@/components/identity-context";
import {
  deleteRequest, setSupplyNote, updateRequestStatus, withdrawSupplyRequest, type OfficeSupplyRequest,
} from "@/lib/office-supplies-store";
import { SUPPLY_NOTE_MAX, canWithdrawSupply, itemsSummary } from "@/lib/office-supplies-view";
import { fmtDateGB, fmtEGPFull, fmtTimeShort } from "@/lib/format";
import { CostDialog, StatusControl } from "./status-control";
import { SupplyStatusPill, UrgencyChip } from "./supply-pills";

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm text-primary">{children}</dd>
    </div>
  );
}

/**
 * One request: items in full, who asked and when, status (editable with supplies_manage), cost
 * (correctable once Done), the office team's note (written with supplies_manage, read by the
 * requester), withdraw (requester, while New) and delete.
 */
export function RequestDetailsSheet({ req, onOpenChange, canManage, canViewCost, showRequester, onChanged }: {
  req: OfficeSupplyRequest | null;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
  canViewCost: boolean;
  showRequester: boolean;
  onChanged: (msg: string) => void;
}) {
  const identity = useIdentity();
  const by = { id: identity.employeeId, name: identity.employeeName };
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [costOpen, setCostOpen] = useState(false);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const reqId = req?.id;
  const savedNote = req?.adminNote ?? "";
  useEffect(() => { setNote(savedNote); setNoteError(null); }, [reqId, savedNote]);
  const noteDirty = note.trim() !== savedNote;

  function saveNote() {
    if (!req) return;
    const res = setSupplyNote(req.id, note, by);
    if (!res.ok) { setNoteError(res.error); return; }
    onChanged(note.trim() ? `Note saved. ${req.employeeName} sees it on the request.` : "Note removed.");
  }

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
              {showRequester && <Fact label="Requested by"><bdi>{req.employeeName}</bdi><span className="block text-xs text-muted">{req.employeeRole}</span></Fact>}
              <Fact label="Sent">{fmtDateGB(req.createdAt)}<span className="block text-xs tabular-nums text-muted">{fmtTimeShort(req.createdAt)}</span></Fact>
              <Fact label="Urgency"><UrgencyChip urgency={req.urgency} /></Fact>
              <Fact label="Status">
                {canManage ? <StatusControl req={req} onChanged={onChanged} className="mt-1" /> : <SupplyStatusPill status={req.status} />}
              </Fact>
              {canViewCost && (
                <Fact label="Cost">
                  <span className="tabular-nums">{req.cost != null ? fmtEGPFull(req.cost) : "Not entered"}</span>
                  {canManage && req.status === "Done" && (
                    <Button variant="link" className="ml-2 h-auto p-0 text-sm" onClick={() => setCostOpen(true)}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden /> Change<span className="sr-only"> the cost</span>
                    </Button>
                  )}
                </Fact>
              )}
              {req.updatedByName && <Fact label="Last updated">{req.updatedByName}<span className="block text-xs text-muted">{fmtDateGB(req.updatedAt)}, {fmtTimeShort(req.updatedAt)}</span></Fact>}
            </dl>

            <h3 className="mt-6 text-sm font-semibold text-primary">Items ({req.items.length})</h3>
            <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
              {req.items.map((it, i) => (
                <li key={i} className="flex items-start justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-primary" dir="auto"><bdi>{it.name}</bdi></p>
                    {it.notes && <p className="mt-0.5 text-xs text-secondary" dir="auto">{it.notes}</p>}
                  </div>
                  <span className="shrink-0 text-sm tabular-nums text-secondary">× {it.quantity || "1"}</span>
                </li>
              ))}
            </ul>

            {canManage ? (
              <div className="mt-6">
                <FormField label="Note to the requester" htmlFor="supply-note" error={noteError ?? undefined}
                  help={`${showRequester ? req.employeeName : "The requester"} sees this note on the request. ${note.trim().length} / ${SUPPLY_NOTE_MAX}`}>
                  <Textarea id="supply-note" rows={3} dir="auto" value={note} maxLength={SUPPLY_NOTE_MAX + 50}
                    onChange={e => { setNote(e.target.value); setNoteError(null); }}
                    placeholder="e.g. Ordered, arriving Thursday" aria-invalid={!!noteError} />
                </FormField>
                <div className="mt-2 flex gap-2">
                  <Button variant="outline" className="h-11" disabled={!noteDirty} onClick={saveNote}>{savedNote && !note.trim() ? "Remove note" : "Save note"}</Button>
                  {noteDirty && <Button variant="ghost" className="h-11" onClick={() => { setNote(savedNote); setNoteError(null); }}>Discard</Button>}
                </div>
              </div>
            ) : (
              <>
                <h3 className="mt-6 text-sm font-semibold text-primary">Note from the office team</h3>
                <p className={req.adminNote ? "mt-1 text-sm text-secondary" : "mt-1 text-sm italic text-muted"} dir="auto">{req.adminNote || "No note yet."}</p>
              </>
            )}

            {canWithdrawSupply(req, identity.employeeId) && (
              <div className="mt-8 border-t border-border pt-4">
                <Button variant="outline" className="h-11" onClick={() => setConfirmWithdraw(true)}>
                  <Undo2 className="h-4 w-4" aria-hidden /> Withdraw request
                </Button>
                <p className="mt-2 text-xs text-muted">Possible while the request is New. Once the office team picks it up, ask them instead.</p>
              </div>
            )}
            {req.status === "Withdrawn" && req.withdrawnAt && (
              <p className="mt-6 text-sm text-secondary">Withdrawn on {fmtDateGB(req.withdrawnAt)}, {fmtTimeShort(req.withdrawnAt)}.</p>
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
            <ConfirmDialog
              open={confirmWithdraw}
              onOpenChange={setConfirmWithdraw}
              title="Withdraw this request?"
              description={`${itemsSummary(req.items)}. The office team will not act on it. To ask again, send a new request.`}
              confirmLabel="Withdraw"
              variant="default"
              onConfirm={() => {
                const res = withdrawSupplyRequest(req.id, by);
                onChanged(res.ok ? "Request withdrawn." : res.error);
              }}
            />
            {canManage && req.status === "Done" && (
              <CostDialog key={`${req.id}:${req.cost ?? ""}`} open={costOpen} onOpenChange={setCostOpen} req={req}
                title="Change the cost" confirmLabel="Save cost"
                onDone={cost => {
                  const res = updateRequestStatus(req.id, "Done", by, cost);
                  if (!res.ok) return res.error;
                  onChanged(`Cost saved: ${fmtEGPFull(cost)}.`);
                  return null;
                }} />
            )}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
