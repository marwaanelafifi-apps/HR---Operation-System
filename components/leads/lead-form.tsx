"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Lead, LeadInterestType, LeadSource,
  LeadsIdentity,
  LEAD_SOURCES, LEAD_INTEREST_TYPES,
  addLead, updateLead, checkDuplicatePhone,
} from "@/lib/leads-store";
import { todayISO } from "@/lib/format";

const EMPTY_FORM = { clientName: "", clientNumber: "", interestType: "" as LeadInterestType | "", interestDetails: "", budget: "", source: "" as LeadSource | "", leadDate: "", notes: "", project: "", unitType: "" };
type FormState = typeof EMPTY_FORM;

export function LeadForm({ identity, editLead, onSave, onClose }: { identity: LeadsIdentity; editLead?: Lead; onSave: () => void; onClose: () => void }) {
  const isEdit = !!editLead;
  const [form, setForm] = useState<FormState>(
    isEdit
      ? { clientName: editLead.clientName, clientNumber: editLead.clientNumber, interestType: editLead.interestType, interestDetails: editLead.interestDetails, budget: editLead.budget, source: editLead.source, leadDate: editLead.leadDate || todayISO(), notes: editLead.notes, project: editLead.project || "", unitType: editLead.unitType || "" }
      : { ...EMPTY_FORM, leadDate: todayISO() }
  );
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [dupLead, setDupLead] = useState<Lead | null>(null);

  function set(k: keyof FormState, v: string) {
    setForm(p => ({ ...p, [k]: v }));
    setErrors(p => ({ ...p, [k]: undefined }));
    if (k === "clientNumber") setDupLead(checkDuplicatePhone(v, editLead?.id));
  }

  function validate() {
    const e: typeof errors = {};
    if (!form.clientName.trim()) e.clientName = "Required";
    if (!form.clientNumber.trim()) e.clientNumber = "Required";
    if (!form.interestType) e.interestType = "Required";
    if (!form.budget.trim()) e.budget = "Required";
    return e;
  }

  function save() {
    const e = validate();
    if (Object.keys(e).length) { setErrors(e); return; }
    if (isEdit) {
      updateLead(editLead.id, {
        clientName: form.clientName.trim(), clientNumber: form.clientNumber.trim(),
        interestType: form.interestType as LeadInterestType, interestDetails: form.interestDetails.trim(),
        budget: form.budget.trim(), source: form.source as LeadSource,
        notes: form.notes.trim(), leadDate: form.leadDate || todayISO(),
        project: form.project.trim(), unitType: form.unitType.trim(),
      });
    } else {
      addLead({
        clientName: form.clientName.trim(), clientNumber: form.clientNumber.trim(),
        interestType: form.interestType as LeadInterestType, interestDetails: form.interestDetails.trim(),
        budget: form.budget.trim(), source: form.source as LeadSource,
        notes: form.notes.trim(), channel: identity.team,
        submittedById: identity.employeeId, submittedByName: identity.employeeName,
        leadDate: form.leadDate || todayISO(),
        project: form.project.trim(), unitType: form.unitType.trim(),
      });
    }
    onSave();
  }

  const inp = (label: string, key: keyof FormState, required?: boolean, type = "text") => (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
        {label}{required && <span className="ml-0.5 text-rose-500">*</span>}
      </label>
      <input type={type} value={form[key] as string} onChange={e => set(key, e.target.value)}
        className={cn("w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:bg-slate-800 dark:text-slate-100",
          errors[key] ? "border-rose-400" : "border-slate-200 dark:border-slate-700")} />
      {errors[key] && <p className="mt-0.5 text-xs text-rose-500">{errors[key]}</p>}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-xl dark:bg-slate-900 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 p-5 dark:border-slate-700">
          <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">{isEdit ? "Edit Lead" : "Add Lead"}</h2>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-700"><X className="h-4 w-4 text-slate-500" /></button>
        </div>
        <div className="grid grid-cols-2 gap-4 p-5">
          {inp("Client Name", "clientName", true)}
          <div>
            {inp("Client Number", "clientNumber", true)}
            {dupLead && (
              <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-900/40 dark:bg-amber-900/20">
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Duplicate:</span>
                <span className="text-xs text-amber-700 dark:text-amber-400">{dupLead.clientName} · {dupLead.status}</span>
              </div>
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Interest Type<span className="ml-0.5 text-rose-500">*</span></label>
            <select value={form.interestType} onChange={e => set("interestType", e.target.value)}
              className={cn("w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:bg-slate-800 dark:text-slate-100", errors.interestType ? "border-rose-400" : "border-slate-200 dark:border-slate-700")}>
              <option value="">Select…</option>
              {LEAD_INTEREST_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            {errors.interestType && <p className="mt-0.5 text-xs text-rose-500">{errors.interestType}</p>}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Source</label>
            <select value={form.source} onChange={e => set("source", e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
              <option value="">Select…</option>
              {LEAD_SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Interest Details</label>
            <textarea rows={2} value={form.interestDetails} onChange={e => set("interestDetails", e.target.value)}
              className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
          {inp("Project", "project")}
          {inp("Unit Type", "unitType")}
          {inp("Budget", "budget", true)}
          {inp("Lead Date", "leadDate", false, "date")}
          <div className="col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Notes</label>
            <textarea rows={2} value={form.notes} onChange={e => set("notes", e.target.value)}
              className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
        </div>
        {!isEdit && (
          <div className="border-t border-slate-100 px-5 py-3 dark:border-slate-700">
            <p className="text-xs text-slate-400">
              Submitting as <span className="font-medium text-slate-600 dark:text-slate-300"><bdi>{identity.employeeName}</bdi></span>
              {" · "}<span className="font-medium text-brand-700 dark:text-brand-300">{identity.team}</span>
            </p>
          </div>
        )}
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4 dark:border-slate-700">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} className="bg-brand-700 hover:bg-brand-800 text-white">{isEdit ? "Save Changes" : "Save Lead"}</Button>
        </div>
      </div>
    </div>
  );
}
