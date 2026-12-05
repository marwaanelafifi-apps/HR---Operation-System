"use client";

import { useEffect, useState } from "react";
import {
  BadgeDollarSign, Building2, ChevronRight, FileText, Hash, Layers,
  Pencil, Plus, Ruler, Trash2, Users, X, Check, Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { cn } from "@/lib/utils";
import {
  addDeal, updateDeal, deleteDeal, loadDeals, getDealByLeadId,
  computeCommissionAmount, computePartyAmount, computeCompanyNet,
  totalAllocatedPct, isOrganicLead, getSalesEmployees,
  dealStats,
  type Deal, type CommissionParty, type CommissionRole, type DealStatus,
} from "@/lib/deals-store";
import { loadLeads, type Lead } from "@/lib/leads-store";
import { useIdentity } from "@/components/identity-context";
import { dealsAccessFor, visibleDealsFor, type DealView } from "@/lib/deals-access";
import { fmtEGPFull as fmtEGP, todayISO as todayStr } from "@/lib/format";

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtDate(iso: string) {
  if (!iso) return "—";
  return new Date(`${iso}T00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

const STATUS_COLORS: Record<DealStatus, string> = {
  Reservation: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
  Contract:    "bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
  Paid:        "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  Cancelled:   "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
};

const ROLE_LABELS: Record<CommissionRole, string> = {
  Sales:         "Sales Rep",
  TeamLeader:    "Team Leader",
  Supervisor:    "Supervisor",
  MarketingAgent:"Marketing Agent",
};

const ROLE_COLORS: Record<CommissionRole, string> = {
  Sales:         "bg-[#E8F3F1] text-[#0B4F4B] dark:bg-[#0B2927] dark:text-[#8FD4C6]",
  TeamLeader:    "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300",
  Supervisor:    "bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300",
  MarketingAgent:"bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
};

// ── Deal form ─────────────────────────────────────────────────────────────────
interface DealFormProps {
  /** Pre-populated from lead when creating from pipeline */
  prefill?: Partial<Deal> & { isOrganic?: boolean };
  editDeal?: Deal;
  /** Default Sales party for a new deal (the lead's assignee when created from a lead). */
  defaultSales?: { id: string; name: string };
  /** The signed-in user; recorded as creator on new deals only (edits keep the original creator). */
  creator: { id: string; name: string };
  onSave: () => void;
  onClose: () => void;
}

function DealForm({ prefill, editDeal, defaultSales, creator, onSave, onClose }: DealFormProps) {
  const isEdit = !!editDeal;
  const [salesPeople] = useState(getSalesEmployees);
  const src = editDeal ?? prefill;

  // Property fields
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

  // Commission parties
  const [parties, setParties] = useState<CommissionParty[]>(() => {
    if (editDeal) return editDeal.parties;
    // Default: Sales rep always present
    const salesId   = src?.parties?.find(p => p.role === "Sales")?.employeeId   ?? defaultSales?.id ?? "";
    const salesName = salesPeople.find(e => e.id === salesId)?.name          ?? defaultSales?.name ?? "";
    const initial: CommissionParty[] = [
      { role: "Sales", employeeId: salesId, employeeName: salesName, pct: 0, amount: 0 },
    ];
    // Auto-add Marketing Agent if lead is organic
    if (prefill?.isOrganic && prefill.leadId) {
      initial.push({ role: "MarketingAgent", employeeId: "", employeeName: "", pct: 0, amount: 0 });
    }
    return initial;
  });

  // Computed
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

  // Recalculate all amounts when unitPrice or devPct changes
  function recalcAmounts(ps: CommissionParty[], devComm: number): CommissionParty[] {
    return ps.map(p => ({ ...p, amount: computePartyAmount(devComm, p.pct) }));
  }
  function handleUnitPriceChange(v: number) {
    setUnitPrice(v);
    const dc = computeCommissionAmount(v, devPct);
    setParties(prev => recalcAmounts(prev, dc));
  }
  function handleDevPctChange(v: number) {
    setDevPct(v);
    const dc = computeCommissionAmount(unitPrice, v);
    setParties(prev => recalcAmounts(prev, dc));
  }

  function addParty(role: CommissionRole) {
    if (parties.some(p => p.role === role)) return;
    setParties(prev => [...prev, { role, employeeId: "", employeeName: "", pct: 0, amount: 0 }]);
  }
  function removeParty(role: CommissionRole) {
    if (role === "Sales") return; // Sales is always required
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

  const inputCls = "w-full rounded-xl border border-[#DCE9E6] bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4F4B] focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";
  const labelCls = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#DCE9E6] bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#DCE9E6] px-6 py-4 dark:border-slate-700">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{isEdit ? "Edit Deal" : "New Deal"}</h2>
            {(prefill?.clientName) && (
              <p className="text-sm text-slate-500">{prefill.clientName} · {prefill.clientNumber}</p>
            )}
          </div>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="space-y-6 p-6">

            {/* Property */}
            <div>
              <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#0B4F4B] dark:text-[#8FD4C6]">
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

            {/* Pricing + Developer Commission */}
            <div>
              <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#0B4F4B] dark:text-[#8FD4C6]">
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
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#DCE9E6] bg-[#F5F8F7] px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
                  <BadgeDollarSign className="h-4 w-4 shrink-0 text-[#0B4F4B] dark:text-[#8FD4C6]" />
                  <span className="text-sm text-slate-600 dark:text-slate-300">Developer commission =</span>
                  <span className="text-sm font-bold text-[#0B4F4B] dark:text-[#8FD4C6]">{fmtEGP(devCommission)}</span>
                </div>
              )}
            </div>

            {/* Commission splits */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#0B4F4B] dark:text-[#8FD4C6]">
                  <Users className="h-3.5 w-3.5" /> Commission Split
                </p>
                {addableRoles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {addableRoles.map(role => (
                      <button key={role} onClick={() => addParty(role)}
                        className="flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-500 transition hover:border-[#0B4F4B] hover:text-[#0B4F4B] dark:border-slate-600 dark:text-slate-400">
                        <Plus className="h-3 w-3" /> {ROLE_LABELS[role]}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                {parties.map((party, idx) => (
                  <div key={party.role} className={cn("rounded-xl border p-4", party.role === "Sales" ? "border-[#DCE9E6] bg-[#F5F8F7] dark:border-slate-700 dark:bg-slate-800/50" : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900")}>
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
                          <p className="mt-1 text-xs font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]">{fmtEGP(party.amount)}</p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Summary row */}
              {devCommission > 0 && parties.length > 0 && (
                <div className="mt-3 rounded-xl border border-[#DCE9E6] bg-white dark:border-slate-700 dark:bg-slate-900">
                  <div className="grid divide-x divide-[#DCE9E6] dark:divide-slate-700" style={{ gridTemplateColumns: `repeat(${overAllocated ? 2 : 3}, 1fr)` }}>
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

            {/* Notes */}
            <div>
              <label className={labelCls}>Notes</label>
              <textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)}
                placeholder="Any deal notes, payment plan details, etc."
                className={cn(inputCls, "resize-none")} />
            </div>

          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 border-t border-[#DCE9E6] px-6 py-4 dark:border-slate-700">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!projectName.trim() || !developerName.trim() || overAllocated || !parties.some(p => p.role === "Sales" && p.employeeId)}
            onClick={handleSubmit}
            className="bg-[#0B4F4B] hover:bg-[#093E3B] text-white"
          >
            <Check className="h-4 w-4" /> {isEdit ? "Save Changes" : "Create Deal"}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Deal card ─────────────────────────────────────────────────────────────────

/** Renders a deal already redacted by lib/deals-access: null figures are never shown. */
function DealCard({ deal, onEdit, onDelete }: { deal: DealView; onEdit?: () => void; onDelete?: () => void }) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      {/* Top row */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{deal.projectName}</h3>
            <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS_COLORS[deal.dealStatus])}>
              {deal.dealStatus}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-slate-500">{deal.developerName}{deal.unitNumber ? ` · Unit ${deal.unitNumber}` : ""}{deal.area ? ` · ${deal.area} m²` : ""}</p>
        </div>
        {onEdit && onDelete && (
        <div className="flex items-center gap-1">
          <button onClick={onEdit} aria-label="Edit deal" className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-[#0B4F4B] dark:hover:bg-slate-800"><Pencil className="h-4 w-4" /></button>
          {confirmDelete ? (
            <div className="flex items-center gap-1">
              <button onClick={onDelete} className="rounded px-2 py-1 text-xs bg-rose-500 text-white hover:bg-rose-600">Delete</button>
              <button onClick={() => setConfirmDelete(false)} className="rounded px-2 py-1 text-xs text-slate-400 hover:text-slate-600">Cancel</button>
            </div>
          ) : (
            <button onClick={() => setConfirmDelete(true)} aria-label="Delete deal" className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-slate-800"><Trash2 className="h-4 w-4" /></button>
          )}
        </div>
        )}
      </div>

      {/* Client + unit price */}
      <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Client</p>
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{deal.clientName || "—"}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Unit Price</p>
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{fmtEGP(deal.unitPrice)}</p>
        </div>
        {deal.developerCommissionAmount !== null && (
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Dev. Commission ({deal.developerCommissionPct}%)</p>
            <p className="text-sm font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]">{fmtEGP(deal.developerCommissionAmount)}</p>
          </div>
        )}
        {deal.companyNet !== null && (
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Company Net</p>
            <p className={cn("text-sm font-semibold", deal.companyNet >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600")}>{fmtEGP(deal.companyNet)}</p>
          </div>
        )}
        {deal.developerCommissionAmount === null && deal.myCommission !== null && (
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Your Commission</p>
            <p className="text-sm font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]">{fmtEGP(deal.myCommission)}</p>
          </div>
        )}
      </div>

      {/* Commission parties */}
      {deal.parties.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {deal.parties.map(p => (
            <div key={p.role} className={cn("rounded-lg px-3 py-1.5 text-xs", ROLE_COLORS[p.role])}>
              <span className="font-semibold">{ROLE_LABELS[p.role]}</span>
              {" · "}{p.employeeName || "—"}
              {p.pct !== null && p.amount !== null && p.pct > 0 && <span className="ml-1.5 opacity-70">{p.pct}% = {fmtEGP(p.amount)}</span>}
            </div>
          ))}
        </div>
      )}

      {/* Dates + notes */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
        {deal.reservationDate && <span>Reservation: {fmtDate(deal.reservationDate)}</span>}
        {deal.contractDate    && <span>Contract: {fmtDate(deal.contractDate)}</span>}
        {deal.notes && <span className="truncate max-w-xs italic">&quot;{deal.notes}&quot;</span>}
      </div>
    </div>
  );
}

// ── Main workspace ────────────────────────────────────────────────────────────
export function DealsWorkspace() {
  const identity = useIdentity();
  const access = dealsAccessFor(identity.employeeRole);
  const [deals, setDeals]       = useState<Deal[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editDeal, setEditDeal] = useState<Deal | null>(null);
  const [filterStatus, setFilterStatus] = useState<DealStatus | "All">("All");
  const [filterEmp, setFilterEmp]       = useState("all");
  const [searchQ, setSearchQ]           = useState("");

  useEffect(() => { refresh(); }, []);
  function refresh() { setDeals(loadDeals()); }

  // Visibility and commission redaction per role (lib/deals-access.ts).
  const submittedLeadIds = new Set(
    access.scope === "marketeer" ? loadLeads().filter(l => l.submittedById === identity.employeeId).map(l => l.id) : [],
  );
  const myDeals = visibleDealsFor(deals, { employeeId: identity.employeeId, role: identity.employeeRole }, submittedLeadIds);

  const visible = myDeals
    .filter(d => filterStatus === "All" || d.dealStatus === filterStatus)
    .filter(d => filterEmp === "all" || d.parties.some(p => p.employeeId === filterEmp))
    .filter(d => !searchQ || d.clientName.toLowerCase().includes(searchQ.toLowerCase()) || d.projectName.toLowerCase().includes(searchQ.toLowerCase()) || d.developerName.toLowerCase().includes(searchQ.toLowerCase()));

  const active = myDeals.filter(d => d.dealStatus !== "Cancelled");
  const stats = dealStats(deals.filter(d => d.dealStatus !== "Cancelled")); // full-view roles only
  const tiles: { label: string; value: string | number; color: string }[] = [
    { label: "Active Deals", value: active.length, color: "text-slate-900 dark:text-white" },
    { label: "Reservations", value: active.filter(d => d.dealStatus === "Reservation").length, color: "text-amber-700 dark:text-amber-400" },
    ...(access.commissions === "full" ? [
      { label: "Total Revenue", value: fmtEGP(stats.totalRevenue), color: "text-[#0B4F4B] dark:text-[#8FD4C6]" },
      { label: "Company Net", value: fmtEGP(stats.totalCompanyNet), color: "text-emerald-700 dark:text-emerald-400" },
    ] : access.commissions === "own-line" ? [
      { label: "My Commission", value: fmtEGP(active.reduce((sum, d) => sum + (d.myCommission ?? 0), 0)), color: "text-[#0B4F4B] dark:text-[#8FD4C6]" },
    ] : [
      { label: "Paid", value: active.filter(d => d.dealStatus === "Paid").length, color: "text-emerald-700 dark:text-emerald-400" },
    ]),
  ];

  return (
    <div className="pb-10">
      {/* Header */}
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0B4F4B] dark:text-[#8FD4C6]">Management</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white sm:text-4xl">Deals</h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Track won deals, commission splits, and revenue.</p>
      </header>

      {/* Stat tiles */}
      <div className={cn("mb-6 grid grid-cols-2 gap-3", tiles.length === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3")}>
        {tiles.map(({ label, value, color }) => (
          <div key={label} className="rounded-2xl border border-[#DCE9E6] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
            <p className={cn("mt-1.5 text-xl font-bold", color)}>{value}</p>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <input value={searchQ} onChange={e => setSearchQ(e.target.value)}
          placeholder="Search client, project, developer…"
          className="flex-1 max-w-xs rounded-xl border border-[#DCE9E6] bg-white px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value as typeof filterStatus)}
          className="rounded-xl border border-[#DCE9E6] bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
          <option value="All">All statuses</option>
          <option value="Reservation">Reservation</option>
          <option value="Contract">Contract</option>
          <option value="Paid">Paid</option>
          <option value="Cancelled">Cancelled</option>
        </select>
        <select value={filterEmp} onChange={e => setFilterEmp(e.target.value)}
          className="rounded-xl border border-[#DCE9E6] bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
          <option value="all">All People</option>
          {/* unique parties across all roles */}
          {Array.from(
            new Map(myDeals.flatMap(d => d.parties).filter(p => p.employeeId).map(p => [p.employeeId, p.employeeName]))
          ).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <span className="text-sm text-slate-400">{visible.length} deal{visible.length !== 1 && "s"}</span>
        {access.canManage && (
          <Button onClick={() => setShowForm(true)} className="ml-auto bg-[#0B4F4B] hover:bg-[#093E3B] text-white">
            <Plus className="h-4 w-4" /> New Deal
          </Button>
        )}
      </div>

      {/* List */}
      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DCE9E6] bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <FileText className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-slate-400">
            {access.canManage ? "No deals yet. Create one from a won lead or use the button above." : "No deals to show yet. Deals you are part of will appear here."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map(deal => (
            <DealCard key={deal.id} deal={deal}
              onEdit={access.canManage ? () => setEditDeal(deals.find(d => d.id === deal.id) ?? null) : undefined}
              onDelete={access.canManage ? () => { deleteDeal(deal.id); refresh(); } : undefined} />
          ))}
        </div>
      )}

      {showForm && access.canManage && (
        <DealForm
          creator={{ id: identity.employeeId, name: identity.employeeName }}
          onSave={() => { refresh(); setShowForm(false); }}
          onClose={() => setShowForm(false)} />
      )}
      {editDeal && access.canManage && (
        <DealForm
          editDeal={editDeal}
          creator={{ id: identity.employeeId, name: identity.employeeName }}
          onSave={() => { refresh(); setEditDeal(null); }}
          onClose={() => setEditDeal(null)} />
      )}
    </div>
  );
}

// ── Exported helper for creating a deal from a Won lead ───────────────────────
export function CreateDealFromLead({ lead, onSave, onClose }: { lead: Lead; onSave: () => void; onClose: () => void }) {
  const identity = useIdentity();
  const isOrganic = isOrganicLead(lead.channel, lead.source);
  const existing  = getDealByLeadId(lead.id);

  if (existing) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" onClick={onClose}>
        <div className="w-full max-w-sm rounded-2xl border border-[#DCE9E6] bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900" onClick={e => e.stopPropagation()}>
          <div className="mb-4 flex items-center gap-3">
            <Info className="h-5 w-5 text-amber-500" />
            <h3 className="font-semibold text-slate-900 dark:text-white">Deal already exists</h3>
          </div>
          <p className="text-sm text-slate-500">A deal for <strong>{lead.clientName}</strong> was already created ({existing.projectName}).</p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <DealForm
      prefill={{
        leadId: lead.id,
        clientName: lead.clientName,
        clientNumber: lead.clientNumber,
        projectName: lead.project ?? "",
        unitType: lead.unitType ?? "",
        isOrganic,
      }}
      defaultSales={lead.assignedToId ? { id: lead.assignedToId, name: lead.assignedToName ?? "" } : undefined}
      creator={{ id: identity.employeeId, name: identity.employeeName }}
      onSave={onSave}
      onClose={onClose} />
  );
}
