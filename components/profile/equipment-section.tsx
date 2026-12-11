"use client";

import { useEffect, useState } from "react";
import { Package, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtDateGB } from "@/lib/format";
import { uid } from "@/lib/ids";
import { addEquipmentItem, loadEquipment, markEquipmentReturned, onEquipmentChanged, type EquipmentItem } from "@/lib/equipment-store";

/** Equipment & assets with the assign dialog (moved from employee-profile.tsx unchanged). */
export function EquipmentSection({ employeeId, isAdmin, viewerName }: { employeeId: string; isAdmin: boolean; viewerName: string }) {
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [addEquipModal, setAddEquipModal] = useState(false);
  const [newEquip, setNewEquip] = useState({ name: "", serialOrCode: "" });
  const [equipConfirmReturn, setEquipConfirmReturn] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setEquipment(loadEquipment(employeeId));
    refresh();
    return onEquipmentChanged(refresh);
  }, [employeeId]);

  return (
    <>
      {/* ── Equipment ── */}
      <div className="rounded-3xl border border-brand-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-brand-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white">Equipment &amp; Assets</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {equipment.length === 0 ? "No equipment currently assigned." : `${equipment.length} item${equipment.length === 1 ? "" : "s"} assigned`}
            </p>
          </div>
          {isAdmin && (
            <Button onClick={() => setAddEquipModal(true)} variant="outline" className="border-brand-100 text-xs">
              <Plus className="h-3.5 w-3.5 mr-1" /> Assign item
            </Button>
          )}
        </div>
        {equipment.length === 0 ? (
          <div className="px-6 py-8 text-center">
            <Package className="mx-auto mb-2 h-8 w-8 text-slate-200 dark:text-slate-700" />
            <p className="text-sm text-slate-400">No equipment assigned yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-brand-100 dark:divide-slate-800">
            {equipment.map(item => (
              <div key={item.id} className="flex items-center justify-between gap-4 px-6 py-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 dark:bg-slate-800">
                    <Package className="h-4 w-4 text-slate-500" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{item.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {item.serialOrCode && <span className="font-mono">{item.serialOrCode} · </span>}
                      Assigned {fmtDateGB(item.assignedAt, "")} by {item.assignedBy}
                    </p>
                  </div>
                </div>
                {isAdmin && (
                  equipConfirmReturn === item.id ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button onClick={() => { markEquipmentReturned(item.id); setEquipConfirmReturn(null); }} className="rounded-lg bg-rose-500 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-600">Confirm return</button>
                      <button onClick={() => setEquipConfirmReturn(null)} className="text-xs text-slate-400 hover:text-slate-600">Cancel</button>
                    </div>
                  ) : (
                    <button onClick={() => setEquipConfirmReturn(item.id)} className="shrink-0 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition dark:border-slate-700 dark:bg-slate-900">
                      Mark returned
                    </button>
                  )
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Assign equipment modal ── */}
      {addEquipModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setAddEquipModal(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Assign equipment</h3>
              <button onClick={() => setAddEquipModal(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500 uppercase tracking-wide">Item name *</label>
                <input value={newEquip.name} onChange={e => setNewEquip(p => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. MacBook Pro 14, iPhone 14, Access card"
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500 uppercase tracking-wide">Serial / Code (optional)</label>
                <input value={newEquip.serialOrCode} onChange={e => setNewEquip(p => ({ ...p, serialOrCode: e.target.value }))}
                  placeholder="e.g. SN-12345 or CARD-007"
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAddEquipModal(false)}>Cancel</Button>
              <Button
                onClick={() => {
                  if (!newEquip.name.trim()) return;
                  addEquipmentItem({
                    id: uid("eq"),
                    employeeId,
                    name: newEquip.name.trim(),
                    serialOrCode: newEquip.serialOrCode.trim() || undefined,
                    assignedAt: new Date().toISOString(),
                    assignedBy: viewerName,
                  });
                  setNewEquip({ name: "", serialOrCode: "" });
                  setAddEquipModal(false);
                }}
                disabled={!newEquip.name.trim()}
                className="bg-brand-700 text-white hover:bg-brand-800"
              >
                Assign
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
