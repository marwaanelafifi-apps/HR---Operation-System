"use client";

import { useEffect, useState } from "react";
import { BadgeDollarSign, Building2, Check, Plus, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { cn } from "@/lib/utils";
import {
  addDeal, updateDeal, getSalesEmployees,
  computeCommissionAmount, computePartyAmount, computeCompanyNet,
  totalAllocatedPct,
  type Deal, type CommissionParty, type CommissionRole, type DealStatus,
} from "@/lib/deals-store";
import { fmtEGPFull as fmtEGP, todayISO as todayStr } from "@/lib/format";
import { ROLE_LABELS, ROLE_COLORS } from "./helpers";

interface DealFormProps {
  prefill?: Partial<Deal> & { isOrganic?: boolean };
  editDeal?: Deal;
  defaultSales?: { id: string; name: string };
  creator: { id: string; name: string };
  onSave: () => void;
  onClose: () => void;
}

export function DealForm({ prefill, editDeal, defaultSales, creator, onSave, onClose }: DealFormProps) {
  const isEdit = !!editDeal;
  const [salesPeople] = useState(getSalesEmployees);
  const src = editDeal ?? prefill;

  const [projectName,   setProjectName]   = useState(src?.projectName   ?? "");
  const [developerName, setDeveloperName] = useState(src?.developerName ?? "");
  const [unitType,      setUnitType]      = useState(src?.unitType       ?? "");
  const [unitNumber,    setUnitNumber]    = useState(src?.unitNumber     ?? "");
  const [area,          setArea]          = useState(src?.area           ?? "");
  const [unitPrice,     setUnitPrice]     = useState(src?.unitPrice      ?? 0);
  const [devPct,        setDevPct]        = useState(src?.developerCommissionPct ?? 0);
  const [dealStatus,    setDealStatus]    = useState<DealStatus>(src?.dealStatus ?? "Reservation");
  const [reservationDate, setReservationDate] = useState(src?.reservationDate ?? todayStr());
  const [contractDate,    setContractDate]    = useState(src?.contractDate    ?? "");
  const [notes,         setNotes]         = useState(src?.notes          ?? "");

  const [parties, setParties] = useState<CommissionParty[]>(() => {
    if (editDeal) return editDeal.parties;
    const salesId   = src?.parties?.find(p => p.role === "Sales")?.employeeId   ?? defaultSales?.id ?? "";
    const salesName = salesPeople.find(e => e.id === salesId)?.name          ?? defaultSales?.name ?? "";
    const initial: CommissionParty[] = [
      { role: "Sales", employeeId: salesId, employeeName: salesName, pct: 0, amount: 0 },
    ];
    if (prefill?.isOrganic && prefill.leadId) {
      initial.push({ role: "MarketingAgent", employeeId: "", employeeName: "", pct: 0, amount: 0 });
    }
    return initial;
  });

  const devCommission = computeCommissionAmount(unitPrice, devPct);
  const totalPct      = totalAllocatedPct(parties);
  const companyNet    = computeCompanyNet(devCommission, parties);
  const overAllocated = totalPct > 100;

  function updateParty(idx: number, field: keyof CommissionParty, value: string | number) {
    setParties(prev => prev.map((p, i) => {
      if (i !== idx) return p;
      const updated = { ...p, [field]: value };
      if (field === "pct") {
        updated.amount = computePartyAmount(devCommission, Number(value));
      }
      if (field === "employeeId") {
        const emp = salesPeople.find(e => e.id === value);
        updated.employeeName = emp?.name ?? "";
      }
      return updated;
    }));
  }

  function recalcAmounts(ps: CommissionParty[], devComm: number): CommissionParty[] {
    return ps.map(p => ({ ...p, amount: computePartyAmount(devComm, p.pct) }));
  }
  function handleUnitPriceChange(v: number) {
    setUnitPrice(v);
    setParties(prev => recalcAmounts(prev, computeCommissionAmount(v, devPct)));
  }
  function handleDevPctChange(v: number) {
    setDevPct(v);
    setParties(prev => recalcAmounts(prev, computeCommissionAmount(unitPrice, v)));
  }

  function addParty(role: CommissionRole) {
    if (parties.some(p => p.role === role)) return;
    setParties(prev => [...prev, { role, employeeId: "", employeeName: "", pct: 0, amount: 0 }]);
  }
  function removeParty(role: CommissionRole) {
    if (role === "Sales") return;
    setParties(prev => prev.filter(p => p.role !== role));
  }

  function handleSubmit() {
    const finalParties = recalcAmounts(parties, devCommission);
    const payload = {
      leadId:        prefill?.leadId ?? editDeal?.leadId ?? "",
      clientName:    prefill?.clientName ?? editDeal?.clientName ?? "",
      clientNumber:  prefill?.clientNumber ?? editDeal?.clientNumber ?? "",
      projectName, developerName, unitType, unitNumber, area,
      unitPrice, developerCommissionPct: devPct, developerCommissionAmount: devCommission,
      parties: finalParties,
      companyNet: computeCompanyNet(devCommission, finalParties),
      dealStatus, reservationDate, contractDate, notes,
      createdById:   editDeal?.createdById   ?? creator.id,
      createdByName: editDeal?.createdByName ?? creator.name,
    };
    if (isEdit) {
      updateDeal(editDeal.id, payload);
    } else {
      addDeal(payload);
    }
    onSave();
  }

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const availableRoles: CommissionRole[] = ["TeamLeader", "Supervisor", "MarketingAgent"];
  const addableRoles = availableRoles.filter(r => !parties.some(p => p.role === r));

  const inputCls = "w-full rounded-xl border border-brand-100 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";
  const labelCls = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-brand-100 px-6 py-4 dark:border-slate-700">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{isEdit ? "Edit Deal" : "New Deal"}</h2>
            {prefill?.clientName && (
              <p className="text-sm text-slate-500">{prefill.clientName} · {prefill.clientNumber}</p>
            )}
          </div>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="space-y-6 p-6">

            <div>
              <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-brand-700 dark:text-brand-300">
                <Building2 className="h-3.5 w-3.5" /> Property
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>Project Name *</label>
                  <input value={projectName} onChange={e => setProjectName(e.target.value)} placeholder="e.g. Mazaya 3" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Developer *</label>
                  <input value={developerName} onChange={e => setDeveloperName(e.target.value)} placeholder="e.g. Ora Developers" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Unit Type</label>
                  <input value={unitType} onChange={e => setUnitType(e.target.value)} placeholder="e.g. Apartment 2BR" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Unit Number</label>
                  <input value={unitNumber} onChange={e => setUnitNumber(e.target.value)} placeholder="e.g. B4-301" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Area (m²)</label>
                  <input value={area} onChange={e => setArea(e.target.value)} placeholder="e.g. 120" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Deal Status</label>
                  <select value={dealStatus} onChange={e => setDealStatus(e.target.value as DealStatus)} className={inputCls}>
                    <option value="Reservation">Reservation</option>
                    <option value="Contract">Contract</option>
                    <option value="Paid">Paid</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Reservation Date</label>
                  <DatePicker value={reservationDate} onChange={setReservationDate} />
                </div>
                <div>
                  <label className={labelCls}>Contract Date</label>
                  <DatePicker value={contractDate} onChange={setContractDate} />
                </div>
              </div>
            </div>

            <div>
              <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-brand-700 dark:text-brand-300">
                <BadgeDollarSign className="h-3.5 w-3.5" /> Pricing & Developer Commission
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>Unit Price (EGP) *</label>
                  <input type="number" min={0} value={unitPrice || ""} onChange={e => handleUnitPriceChange(Number(e.target.value))} placeholder="0" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Developer Commission %</label>
                  <input type="number" min={0} max={100} step={0.1} value={devPct || ""} onChange={e => handleDevPctChange(Number(e.target.value))} placeholder="e.g. 2.5" className={inputCls} />
                </div>
              </div>
              {unitPrice > 0 && devPct > 0 && (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-brand-100 bg-brand-25 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
                  <BadgeDollarSign className="h-4 w-4 shrink-0 text-brand-700 dark:text-brand-300" />
                  <span className="text-sm text-slate-600 dark:text-slate-300">Developer commission =</span>
                  <span className="text-sm font-bold text-brand-700 dark:text-brand-300">{fmtEGP(devCommission)}</span>
                </div>
              )}
            </div>

            <div>
              <div className="mb-3 flex items-center justify-between">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-brand-700 dark:text-brand-300">
                  <Users className="h-3.5 w-3.5" /> Commission Split
                </p>
                {addableRoles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {addableRoles.map(role => (
                      <button key={role} onClick={() => addParty(role)}
                        className="flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-500 transition hover:border-brand-700 hover:text-brand-700 dark:border-slate-600 dark:text-slate-400">
                        <Plus className="h-3 w-3" /> {ROLE_LABELS[role]}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                {parties.map((party, idx) => (
                  <div key={party.role} className={cn("rounded-xl border p-4", party.role === "Sales" ? "border-brand-100 bg-brand-25 dark:border-slate-700 dark:bg-slate-800/50" : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900")}>
                    <div className="mb-2 flex items-center justify-between">
                      <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", ROLE_COLORS[party.role])}>
                        {ROLE_LABELS[party.role]}
                      </span>
                      {party.role !== "Sales" && (
                        <button onClick={() => removeParty(party.role)} className="text-slate-300 transition hover:text-rose-500 dark:text-slate-600">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label className={labelCls}>Employee</label>
                        <select value={party.employeeId} onChange={e => updateParty(idx, "employeeId", e.target.value)} className={inputCls}>
                          <option value="">Select…</option>
                          {salesPeople.map(e => <option key={e.id} value={e.id}>{e.name} — {e.role}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>% of Dev. Commission</label>
                        <input type="number" min={0} max={100} step={0.5} value={party.pct || ""}
                          onChange={e => updateParty(idx, "pct", Number(e.target.value))}
                          placeholder="0"
                          className={inputCls} />
                        {party.pct > 0 && devCommission > 0 && (
                          <p className="mt-1 text-xs font-semibold text-brand-700 dark:text-brand-300">{fmtEGP(party.amount)}</p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {devCommission > 0 && parties.length > 0 && (
                <div className="mt-3 rounded-xl border border-brand-100 bg-white dark:border-slate-700 dark:bg-slate-900">
                  <div className="grid divide-x divide-brand-100 dark:divide-slate-700" style={{ gridTemplateColumns: `repeat(${overAllocated ? 2 : 3}, 1fr)` }}>
                    <div className="px-4 py-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Allocated</p>
                      <p className={cn("text-sm font-bold", overAllocated ? "text-rose-600" : "text-slate-900 dark:text-white")}>{totalPct.toFixed(1)}%</p>
                    </div>
                    {!overAllocated && (
                      <div className="px-4 py-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Company Net</p>
                        <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{fmtEGP(companyNet)}</p>
                      </div>
                    )}
                    <div className="px-4 py-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Dev. Commission</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{fmtEGP(devCommission)}</p>
                    </div>
                  </div>
                  {overAllocated && (
                    <p className="border-t border-rose-100 px-4 py-2 text-xs font-semibold text-rose-600 dark:border-rose-900">
                      Total split exceeds 100% — please reduce percentages before saving.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className={labelCls}>Notes</label>
              <textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)}
                placeholder="Any deal notes, payment plan details, etc."
                className={cn(inputCls, "resize-none")} />
            </div>

          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-brand-100 px-6 py-4 dark:border-slate-700">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!projectName.trim() || !developerName.trim() || overAllocated || !parties.some(p => p.role === "Sales" && p.employeeId)}
            onClick={handleSubmit}
            className="bg-brand-700 hover:bg-brand-800 text-white"
          >
            <Check className="h-4 w-4" /> {isEdit ? "Save Changes" : "Create Deal"}
          </Button>
        </div>
      </div>
    </div>
  );
}
