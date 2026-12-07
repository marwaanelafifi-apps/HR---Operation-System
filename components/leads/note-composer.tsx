"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Lead, LeadsIdentity,
} from "@/lib/leads-store";
import { addCRMRequest } from "@/lib/crm-store";
import { addVisit } from "@/lib/requests-store";
import { todayISO } from "@/lib/format";

export function LogRequestModal({ lead, identity, onDone, onClose }: { lead: Lead; identity: LeadsIdentity; onDone: () => void; onClose: () => void }) {
  const [form, setForm] = useState({ leadSource: "", budget: lead.budget || "", feedback: "" });
  function set(k: keyof typeof form, v: string) { setForm(p => ({ ...p, [k]: v })); }
  const canSubmit = form.leadSource.trim() && form.budget.trim() && form.feedback.trim();
  function save() {
    if (!canSubmit) return;
    addCRMRequest({
      employeeId: identity.employeeId, employeeName: identity.employeeName,
      date: todayISO(), clientName: lead.clientName, clientNumber: lead.clientNumber,
      leadSource: form.leadSource, budget: form.budget, feedback: form.feedback,
      leadId: lead.id,
    });
    onDone(); onClose();
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl bg-white shadow-xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 p-5 dark:border-slate-700">
          <div>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Log Client Request</h3>
            <p className="mt-0.5 text-xs text-slate-500">{lead.clientName} · {lead.clientNumber}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-700"><X className="h-4 w-4 text-slate-400" /></button>
        </div>
        <div className="flex flex-col gap-3 p-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Lead Source *</label>
            <input value={form.leadSource} onChange={e => set("leadSource", e.target.value)} placeholder="e.g. Facebook Ad"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Budget *</label>
            <input value={form.budget} onChange={e => set("budget", e.target.value)} placeholder="e.g. 3,500,000 EGP"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Feedback / Notes *</label>
            <textarea rows={3} value={form.feedback} onChange={e => set("feedback", e.target.value)} placeholder="Client requirements, unit preferences…"
              className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4 dark:border-slate-700">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={!canSubmit} onClick={save} className="bg-brand-700 hover:bg-brand-800 text-white">Log Request</Button>
        </div>
      </div>
    </div>
  );
}

export function LogMeetingModal({ lead, identity, onDone, onClose }: { lead: Lead; identity: LeadsIdentity; onDone: () => void; onClose: () => void }) {
  const [form, setForm] = useState({ date: todayISO(), time: "10:00", zone: "", projectName: lead.project || "", meetingLocation: "", notes: "" });
  function set(k: keyof typeof form, v: string) { setForm(p => ({ ...p, [k]: v })); }
  const canSubmit = form.date && form.zone.trim() && form.meetingLocation.trim();
  function save() {
    if (!canSubmit) return;
    addVisit({
      employeeName: identity.employeeName, employeeRole: identity.employeeRole,
      clientName: lead.clientName, clientNumber: lead.clientNumber,
      date: form.date, time: form.time, zone: form.zone,
      projectName: form.projectName, meetingLocation: form.meetingLocation,
      notes: form.notes, leadId: lead.id,
    });
    onDone(); onClose();
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl bg-white shadow-xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 p-5 dark:border-slate-700">
          <div>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Schedule Meeting</h3>
            <p className="mt-0.5 text-xs text-slate-500">{lead.clientName} · {lead.clientNumber}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-700"><X className="h-4 w-4 text-slate-400" /></button>
        </div>
        <div className="flex flex-col gap-3 p-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Date *</label>
              <input type="date" value={form.date} onChange={e => set("date", e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Time</label>
              <input type="time" value={form.time} onChange={e => set("time", e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Zone / Area *</label>
            <input value={form.zone} onChange={e => set("zone", e.target.value)} placeholder="e.g. New Cairo, 6th of October"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Meeting Location *</label>
            <input value={form.meetingLocation} onChange={e => set("meetingLocation", e.target.value)} placeholder="Exact address or landmark"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Project</label>
            <input value={form.projectName} onChange={e => set("projectName", e.target.value)} placeholder="Project name"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Notes</label>
            <textarea rows={2} value={form.notes} onChange={e => set("notes", e.target.value)}
              className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4 dark:border-slate-700">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={!canSubmit} onClick={save} className="bg-brand-700 hover:bg-brand-800 text-white">Schedule</Button>
        </div>
      </div>
    </div>
  );
}
