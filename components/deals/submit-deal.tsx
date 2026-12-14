"use client";

import { useState } from "react";
import { Info, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { useIdentity } from "@/components/identity-context";
import {
  getDealByLeadId, submitDealFromLead, resubmitDeal, isBrokerEditable,
  isOrganicLead,
} from "@/lib/deals-store";
import { todayISO as todayStr } from "@/lib/format";
import type { Lead } from "@/lib/leads-store";
import type { LeadsIdentity } from "@/lib/leads-store";
import { DealForm } from "./deal-form";

export function SubmitDealFromLead({
  lead,
  identity,
  onSave,
  onClose,
}: {
  lead: Lead;
  identity: LeadsIdentity;
  onSave: () => void;
  onClose: () => void;
}) {
  const existing = getDealByLeadId(lead.id);
  const isResubmit = !!existing && isBrokerEditable(existing);
  const isBlocked = !!existing && !isResubmit;

  const src = isResubmit ? existing : null;
  const [projectName,     setProjectName]     = useState(src?.projectName     ?? lead.project     ?? "");
  const [developerName,   setDeveloperName]   = useState(src?.developerName   ?? "");
  const [unitType,        setUnitType]        = useState(src?.unitType        ?? lead.unitType    ?? "");
  const [unitNumber,      setUnitNumber]      = useState(src?.unitNumber      ?? "");
  const [area,            setArea]            = useState(src?.area            ?? "");
  const [unitPrice,       setUnitPrice]       = useState(src?.unitPrice       ?? 0);
  const [reservationDate, setReservationDate] = useState(src?.reservationDate ?? todayStr());
  const [notes,           setNotes]           = useState(src?.notes           ?? "");
  const [saving,          setSaving]          = useState(false);

  if (isBlocked) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" onClick={onClose}>
        <div className="w-full max-w-sm rounded-2xl border border-brand-100 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900" onClick={e => e.stopPropagation()}>
          <div className="mb-4 flex items-center gap-3">
            <Info className="h-5 w-5 text-amber-500" />
            <h3 className="font-semibold text-slate-900 dark:text-white">Deal already submitted</h3>
          </div>
          <p className="text-sm text-slate-500">A deal for <strong><bdi>{lead.clientName}</bdi></strong> was already submitted ({existing.projectName}). Status: <span className="font-medium">{existing.dealStatus}</span>.</p>
          <div className="mt-4 flex justify-end">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </div>
      </div>
    );
  }

  function handleSubmit() {
    setSaving(true);
    if (isResubmit && existing) {
      resubmitDeal(existing.id, { projectName, developerName, unitType, unitNumber, area, unitPrice, reservationDate, notes });
    } else {
      submitDealFromLead({
        leadId: lead.id,
        clientName: lead.clientName,
        clientNumber: lead.clientNumber,
        projectName,
        developerName,
        unitType,
        unitNumber,
        area,
        unitPrice,
        reservationDate,
        notes,
        createdById: identity.employeeId,
        createdByName: identity.employeeName,
      });
    }
    setSaving(false);
    onSave();
  }

  const inputCls = "w-full rounded-xl border border-brand-100 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white";

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/50 p-4 pt-12" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl border border-brand-100 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-brand-50 p-5 dark:border-slate-700/60">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {isResubmit ? "Resubmit Deal" : "Submit Deal for Approval"}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500"><bdi>{lead.clientName}</bdi></p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5" /></button>
        </div>

        <div className="space-y-4 p-5">
          {isResubmit && existing?.returnNote && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
              <span className="font-semibold">Manager note: </span>{existing.returnNote}
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">Make your corrections below and resubmit.</p>
            </div>
          )}
          {!isResubmit && (
            <div className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800 dark:border-orange-700 dark:bg-orange-950/40 dark:text-orange-200">
              <strong>Pending approval:</strong> Your manager will review and complete the commission split before the deal becomes active.
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Project Name <span className="text-danger-500">*</span></label>
              <input value={projectName} onChange={e => setProjectName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Developer Name <span className="text-danger-500">*</span></label>
              <input value={developerName} onChange={e => setDeveloperName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Unit Type</label>
              <input value={unitType} onChange={e => setUnitType(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Unit Number</label>
              <input value={unitNumber} onChange={e => setUnitNumber(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Area (m²)</label>
              <input value={area} onChange={e => setArea(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Unit Price (EGP) <span className="text-danger-500">*</span></label>
              <input type="number" min={0} value={unitPrice || ""} onChange={e => setUnitPrice(Number(e.target.value))} className={inputCls + " tabular-nums"} />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Reservation Date</label>
            <DatePicker value={reservationDate} onChange={v => setReservationDate(v ?? todayStr())} />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Notes</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} className={inputCls} />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-brand-50 p-5 dark:border-slate-700/60">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={saving || !projectName || !developerName || unitPrice <= 0} className="bg-brand-700 hover:bg-brand-800 text-white">
            {saving ? "Submitting…" : isResubmit ? "Resubmit for Approval" : "Submit for Approval"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function CreateDealFromLead({ lead, onSave, onClose }: { lead: Lead; onSave: () => void; onClose: () => void }) {
  const identity = useIdentity();
  const isOrganic = isOrganicLead(lead.channel, lead.source);
  const existing  = getDealByLeadId(lead.id);

  if (existing) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" onClick={onClose}>
        <div className="w-full max-w-sm rounded-2xl border border-brand-100 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900" onClick={e => e.stopPropagation()}>
          <div className="mb-4 flex items-center gap-3">
            <Info className="h-5 w-5 text-amber-500" />
            <h3 className="font-semibold text-slate-900 dark:text-white">Deal already exists</h3>
          </div>
          <p className="text-sm text-slate-500">A deal for <strong><bdi>{lead.clientName}</bdi></strong> was already created ({existing.projectName}).</p>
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

