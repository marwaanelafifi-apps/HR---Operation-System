"use client";

import { useState } from "react";
import { CheckCircle2, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { cn } from "@/lib/utils";
import {
  getSalesEmployees, approveDeal, returnDeal,
  computeCommissionAmount, computePartyAmount, computeCompanyNet,
  totalAllocatedPct,
  type Deal, type CommissionParty, type CommissionRole,
} from "@/lib/deals-store";
import { useIdentity } from "@/components/identity-context";
import { fmtEGPFull as fmtEGP, todayISO as todayStr } from "@/lib/format";
import { ROLE_LABELS, ROLE_COLORS } from "./helpers";


export function ApproveDealModal({
  deal,
  onSave,
  onClose,
}: {
  deal: Deal;
  onSave: () => void;
  onClose: () => void;
}) {
  const [salesPeople] = useState(getSalesEmployees);

  const [devPct,    setDevPct]    = useState(0);
  const [parties,   setParties]   = useState<CommissionParty[]>([]);
  const [reservationDate, setReservationDate] = useState(deal.reservationDate || todayStr());

  const devCommission = computeCommissionAmount(deal.unitPrice, devPct);
  const totalPct = totalAllocatedPct(parties);
  const companyNet = computeCompanyNet(devCommission, parties);

  function addParty(role: CommissionRole, employeeId: string, employeeName: string) {
    if (parties.some(p => p.role === role)) return;
    setParties(prev => [...prev, { role, employeeId, employeeName, pct: 0, amount: 0 }]);
  }
  function removeParty(role: CommissionRole) {
    setParties(prev => prev.filter(p => p.role !== role));
  }
  function updatePartyPct(role: CommissionRole, pct: number) {
    setParties(prev => prev.map(p =>
      p.role === role ? { ...p, pct, amount: computePartyAmount(devCommission, pct) } : p
    ));
  }

  const hasSalesParty = parties.some(p => p.role === "Sales");
  const overAllocated = totalPct > 100;
  const canApprove = devPct > 0 && hasSalesParty && !overAllocated;

  function handleApprove() {
    if (!canApprove) return;
    approveDeal(deal.id, {
      developerCommissionPct: devPct,
      developerCommissionAmount: devCommission,
      parties: parties.map(p => ({ ...p, amount: computePartyAmount(devCommission, p.pct) })),
      companyNet,
      reservationDate,
    });
    onSave();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/50 p-4 pt-12" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl border border-brand-100 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-brand-50 p-5 dark:border-slate-700/60">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Approve Deal</h2>
            <p className="mt-0.5 text-sm text-slate-500">{deal.clientName} · {deal.projectName}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5" /></button>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded-xl border border-brand-50 bg-brand-25 p-4 text-sm dark:border-slate-700 dark:bg-slate-800">
            <div className="grid grid-cols-2 gap-2 text-slate-600 dark:text-slate-300">
              <div><span className="font-medium">Developer:</span> {deal.developerName}</div>
              <div><span className="font-medium">Unit Type:</span> {deal.unitType || "—"}</div>
              <div><span className="font-medium">Unit Price:</span> <span className="tabular-nums">{fmtEGP(deal.unitPrice)}</span></div>
              <div><span className="font-medium">Unit #:</span> {deal.unitNumber || "—"}</div>
            </div>
            {deal.notes && <p className="mt-2 italic text-slate-500">&quot;{deal.notes}&quot;</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Developer Commission %</label>
            <div className="flex items-center gap-3">
              <input type="number" min={0} max={100} step={0.1} value={devPct || ""} onChange={e => setDevPct(Number(e.target.value))} className="w-28 rounded-xl border border-brand-100 bg-white px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-brand-700/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              <span className="text-sm text-slate-500">{fmtEGP(devCommission)}</span>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Reservation Date</label>
            <DatePicker value={reservationDate} onChange={v => setReservationDate(v ?? todayStr())} className="w-full rounded-xl border border-brand-100 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Commission Split</label>
              <div className="flex gap-1">
                {(["Sales", "TeamLeader", "Supervisor", "MarketingAgent"] as CommissionRole[])
                  .filter(r => !parties.some(p => p.role === r))
                  .map(r => (
                    <button key={r} onClick={() => {
                      const emp = salesPeople[0];
                      if (emp) addParty(r, emp.id, emp.name);
                    }} className="rounded-lg border border-dashed border-brand-200 px-2 py-1 text-xs text-brand-700 hover:border-brand-400 dark:border-brand-700 dark:text-brand-300">
                      + {ROLE_LABELS[r]}
                    </button>
                  ))}
              </div>
            </div>
            {parties.map(p => (
              <div key={p.role} className="mb-2 flex items-center gap-2 rounded-xl border border-brand-50 bg-white p-2 dark:border-slate-700 dark:bg-slate-800">
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold", ROLE_COLORS[p.role])}>{ROLE_LABELS[p.role]}</span>
                <select value={p.employeeId} onChange={e => {
                  const emp = salesPeople.find(s => s.id === e.target.value);
                  if (!emp) return;
                  setParties(prev => prev.map(x => x.role === p.role ? { ...x, employeeId: emp.id, employeeName: emp.name } : x));
                }} className="flex-1 rounded-lg border border-brand-100 bg-transparent px-2 py-1 text-sm dark:border-slate-600 dark:text-white">
                  {salesPeople.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <input type="number" min={0} max={100} step={0.5} value={p.pct || ""} onChange={e => updatePartyPct(p.role, Number(e.target.value))} className="w-20 rounded-lg border border-brand-100 bg-transparent px-2 py-1 text-sm tabular-nums dark:border-slate-600 dark:text-white" placeholder="%"/>
                <span className="w-28 text-right text-xs tabular-nums text-slate-500">{fmtEGP(computePartyAmount(devCommission, p.pct))}</span>
                <button onClick={() => removeParty(p.role)} className="text-slate-400 hover:text-danger-500"><X className="h-4 w-4" /></button>
              </div>
            ))}
            {parties.length > 0 && (
              <div className="mt-2 flex justify-between rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-2 text-sm font-medium dark:border-emerald-900 dark:bg-emerald-950/40">
                <span className="text-emerald-700 dark:text-emerald-300">Company Net</span>
                <span className={cn("tabular-nums", totalPct > 100 ? "text-danger-500" : "text-emerald-700 dark:text-emerald-300")}>{fmtEGP(companyNet)}</span>
              </div>
            )}
          </div>
        </div>

        {(!hasSalesParty || overAllocated || devPct <= 0) && (
          <div className="mx-5 mb-1 space-y-1">
            {devPct <= 0 && <p className="text-xs text-danger-500">Developer commission % is required.</p>}
            {!hasSalesParty && <p className="text-xs text-danger-500">A Sales Rep party is required.</p>}
            {overAllocated && <p className="text-xs text-danger-500">Total allocated % exceeds 100% — reduce one of the party percentages.</p>}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-brand-50 p-5 dark:border-slate-700/60">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleApprove} disabled={!canApprove} className="bg-emerald-600 hover:bg-emerald-700 text-white">
            <CheckCircle2 className="h-4 w-4" /> Approve → Reservation
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ReturnDealModal({
  deal,
  onSave,
  onClose,
}: {
  deal: Deal;
  onSave: () => void;
  onClose: () => void;
}) {
  const identity = useIdentity();
  const [note, setNote] = useState("");

  function handleReturn() {
    returnDeal(deal.id, note, identity.employeeId, identity.employeeName);
    onSave();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl border border-brand-100 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold text-slate-900 dark:text-white">Return to Broker</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
        </div>
        <p className="mb-3 text-sm text-slate-500">{deal.clientName} · {deal.projectName}</p>
        <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Note for the broker <span className="text-danger-500">*</span></label>
        <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} placeholder="What needs to be corrected or added?" className="w-full rounded-xl border border-brand-100 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleReturn} disabled={!note.trim()} className="bg-amber-600 hover:bg-amber-700 text-white">
            <RotateCcw className="h-4 w-4" /> Return with Note
          </Button>
        </div>
      </div>
    </div>
  );
}
