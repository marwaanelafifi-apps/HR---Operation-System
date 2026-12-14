"use client";

import { useEffect, useState } from "react";
import { BadgeDollarSign, Building2, Check, Plus, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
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

  const selectCls = "flex h-10 w-full rounded-md border border-border bg-surface-card px-3 py-2 text-sm text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1 transition-colors duration-fast";

  return (
    <Dialog open onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-hidden p-0 flex flex-col">
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle>{isEdit ? "Edit Deal" : "New Deal"}</DialogTitle>
          {prefill?.clientName && <p className="text-sm text-muted mt-0.5">{prefill.clientName} · {prefill.clientNumber}</p>}
        </DialogHeader>

        <div className="flex-1 overflow-y-auto">
          <div className="space-y-6 p-6">

            <div>
              <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-brand-700 dark:text-brand-300">
                <Building2 className="h-3.5 w-3.5" /> Property
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Project Name" required htmlFor="deal-project">
                  <Input id="deal-project" value={projectName} onChange={e => setProjectName(e.target.value)} placeholder="e.g. Mazaya 3" />
                </FormField>
                <FormField label="Developer" required htmlFor="deal-developer">
                  <Input id="deal-developer" value={developerName} onChange={e => setDeveloperName(e.target.value)} placeholder="e.g. Ora Developers" />
                </FormField>
                <FormField label="Unit Type" htmlFor="deal-unit-type">
                  <Input id="deal-unit-type" value={unitType} onChange={e => setUnitType(e.target.value)} placeholder="e.g. Apartment 2BR" />
                </FormField>
                <FormField label="Unit Number" htmlFor="deal-unit-number">
                  <Input id="deal-unit-number" value={unitNumber} onChange={e => setUnitNumber(e.target.value)} placeholder="e.g. B4-301" />
                </FormField>
                <FormField label="Area (m²)" htmlFor="deal-area">
                  <Input id="deal-area" value={area} onChange={e => setArea(e.target.value)} placeholder="e.g. 120" />
                </FormField>
                <FormField label="Deal Status" htmlFor="deal-status">
                  <select id="deal-status" value={dealStatus} onChange={e => setDealStatus(e.target.value as DealStatus)} className={selectCls}>
                    <option value="Reservation">Reservation</option>
                    <option value="Contract">Contract</option>
                    <option value="Paid">Paid</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </FormField>
                <FormField label="Reservation Date" htmlFor="deal-res-date">
                  <DatePicker value={reservationDate} onChange={setReservationDate} />
                </FormField>
                <FormField label="Contract Date" htmlFor="deal-contract-date">
                  <DatePicker value={contractDate} onChange={setContractDate} />
                </FormField>
              </div>
            </div>

            <div>
              <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-brand-700 dark:text-brand-300">
                <BadgeDollarSign className="h-3.5 w-3.5" /> Pricing & Developer Commission
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Unit Price (EGP)" required htmlFor="deal-unit-price">
                  <Input id="deal-unit-price" type="number" min={0} value={unitPrice || ""} onChange={e => handleUnitPriceChange(Number(e.target.value))} placeholder="0" />
                </FormField>
                <FormField label="Developer Commission %" htmlFor="deal-dev-pct">
                  <Input id="deal-dev-pct" type="number" min={0} max={100} step={0.1} value={devPct || ""} onChange={e => handleDevPctChange(Number(e.target.value))} placeholder="e.g. 2.5" />
                </FormField>
              </div>
              {unitPrice > 0 && devPct > 0 && (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-25 px-4 py-3 dark:border-brand-800/40 dark:bg-brand-950/20">
                  <BadgeDollarSign className="h-4 w-4 shrink-0 text-brand-700" />
                  <span className="text-sm text-secondary">Developer commission =</span>
                  <span className="text-sm font-bold text-brand-700 tabular-nums">{fmtEGP(devCommission)}</span>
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
                  <div key={party.role} className={cn("rounded-xl border p-4", party.role === "Sales" ? "border-brand-200 bg-brand-25 dark:border-brand-800/40 dark:bg-brand-950/20" : "border-border bg-surface-raised")}>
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
                      <FormField label="Employee" htmlFor={`deal-party-emp-${idx}`} className="sm:col-span-2">
                        <select id={`deal-party-emp-${idx}`} value={party.employeeId} onChange={e => updateParty(idx, "employeeId", e.target.value)} className={selectCls}>
                          <option value="">Select…</option>
                          {salesPeople.map(e => <option key={e.id} value={e.id}>{e.name} — {e.role}</option>)}
                        </select>
                      </FormField>
                      <FormField label="% of Dev. Commission" htmlFor={`deal-party-pct-${idx}`} help={party.pct > 0 && devCommission > 0 ? fmtEGP(party.amount) : undefined}>
                        <Input id={`deal-party-pct-${idx}`} type="number" min={0} max={100} step={0.5} value={party.pct || ""}
                          onChange={e => updateParty(idx, "pct", Number(e.target.value))}
                          placeholder="0" />
                      </FormField>
                    </div>
                  </div>
                ))}
              </div>

              {devCommission > 0 && parties.length > 0 && (
                <div className="mt-3 rounded-xl border border-border bg-surface-card">
                  <div className="grid divide-x divide-border" style={{ gridTemplateColumns: `repeat(${overAllocated ? 2 : 3}, 1fr)` }}>
                    <div className="px-4 py-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Allocated</p>
                      <p className={cn("text-sm font-bold", overAllocated ? "text-danger-700 dark:text-rose-300" : "text-primary")}>{totalPct.toFixed(1)}%</p>
                    </div>
                    {!overAllocated && (
                      <div className="px-4 py-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Company Net</p>
                        <p className="text-sm font-bold text-success-700">{fmtEGP(companyNet)}</p>
                      </div>
                    )}
                    <div className="px-4 py-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Dev. Commission</p>
                      <p className="text-sm font-bold text-primary tabular-nums">{fmtEGP(devCommission)}</p>
                    </div>
                  </div>
                  {overAllocated && (
                    <p className="border-t border-rose-100 px-4 py-2 text-xs font-semibold text-danger-700 dark:border-rose-900/30 dark:text-rose-300">
                      Total split exceeds 100% — please reduce percentages before saving.
                    </p>
                  )}
                </div>
              )}
            </div>

            <FormField label="Notes" htmlFor="deal-notes">
              <textarea id="deal-notes" rows={3} value={notes} onChange={e => setNotes(e.target.value)}
                placeholder="Any deal notes, payment plan details, etc."
                className="flex w-full resize-none rounded-md border border-border bg-surface-card px-3 py-2 text-sm text-primary placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1 transition-colors duration-fast" />
            </FormField>

          </div>
        </div>

        <DialogFooter className="border-t border-border px-6 py-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!projectName.trim() || !developerName.trim() || overAllocated || !parties.some(p => p.role === "Sales" && p.employeeId)}
            onClick={handleSubmit}
            className="bg-brand-700 hover:bg-brand-800 text-white"
          >
            <Check className="h-4 w-4" /> {isEdit ? "Save Changes" : "Create Deal"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
