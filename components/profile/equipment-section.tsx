"use client";

import { useEffect, useState } from "react";
import { Package, Plus, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/recruitment/ui";
import { fmtDateGB } from "@/lib/format";
import { uid } from "@/lib/ids";
import { addEquipmentItem, loadEquipment, markEquipmentReturned, onEquipmentChanged, type EquipmentItem } from "@/lib/equipment-store";

/** Equipment the employee holds. HR assigns items and records returns (returns ask first). */
export function EquipmentSection({ employeeId, employeeName, hrView, viewerName }: { employeeId: string; employeeName: string; hrView: boolean; viewerName: string }) {
  const [items, setItems] = useState<EquipmentItem[]>([]);
  const [assigning, setAssigning] = useState(false);
  const [returning, setReturning] = useState<EquipmentItem | null>(null);
  const [form, setForm] = useState({ name: "", serialOrCode: "" });
  const [tried, setTried] = useState(false);

  useEffect(() => {
    const refresh = () => setItems(loadEquipment(employeeId));
    refresh();
    return onEquipmentChanged(refresh);
  }, [employeeId]);

  function assign(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!form.name.trim()) return;
    addEquipmentItem({ id: uid("eq"), employeeId, name: form.name.trim(), serialOrCode: form.serialOrCode.trim() || undefined, assignedAt: new Date().toISOString(), assignedBy: viewerName });
    setAssigning(false);
  }

  return (
    <Panel id="equipment-heading" title="Equipment and assets"
      description={items.length ? `${items.length} item${items.length === 1 ? "" : "s"} held` : undefined}
      actions={hrView && <Button variant="outline" size="sm" onClick={() => { setForm({ name: "", serialOrCode: "" }); setTried(false); setAssigning(true); }}><Plus aria-hidden className="h-4 w-4" /> Assign item</Button>}>
      {items.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-secondary"><Package aria-hidden className="h-4 w-4 text-muted" />No equipment assigned.</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {items.map(item => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-medium text-primary"><bdi>{item.name}</bdi></p>
                <p className="text-sm text-secondary">{item.serialOrCode && <span className="tabular-nums">{item.serialOrCode} · </span>}Assigned {fmtDateGB(item.assignedAt)} by {item.assignedBy}</p>
              </div>
              {hrView && <Button variant="outline" size="sm" onClick={() => setReturning(item)}><Undo2 aria-hidden className="h-4 w-4" /> Mark returned</Button>}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={assigning} onOpenChange={setAssigning}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={assign} noValidate className="grid gap-4">
            <DialogHeader><DialogTitle>Assign equipment to {employeeName}</DialogTitle><DialogDescription>Recorded as assigned by {viewerName} today.</DialogDescription></DialogHeader>
            <FormField label="Item" htmlFor="eq-name" required error={tried && !form.name.trim() ? "Name the item." : undefined}>
              <Input id="eq-name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Laptop, phone, access card" />
            </FormField>
            <FormField label="Serial number or code (optional)" htmlFor="eq-code">
              <Input id="eq-code" value={form.serialOrCode} onChange={e => setForm(f => ({ ...f, serialOrCode: e.target.value }))} className="tabular-nums" />
            </FormField>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setAssigning(false)}>Cancel</Button>
              <Button type="submit">Assign item</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={returning !== null} onOpenChange={o => { if (!o) setReturning(null); }} variant="default"
        title={returning ? `Mark ${returning.name} as returned?` : ""}
        description={`It leaves ${employeeName}'s list of equipment.`}
        confirmLabel="Mark returned" onConfirm={() => { if (returning) markEquipmentReturned(returning.id); setReturning(null); }} />
    </Panel>
  );
}
