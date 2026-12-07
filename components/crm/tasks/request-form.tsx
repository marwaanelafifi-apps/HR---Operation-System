"use client";

import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addCRMRequest, LEAD_SOURCE_GROUPS } from "@/lib/crm-store";
import { useIdentity } from "@/components/identity-context";
import { inputCls, labelCls } from "./task-form-styles";

export function RequestForm({ date, onDone, onCancel }: { date: string; onDone: () => void; onCancel: () => void }) {
  const { employeeId: ME_ID, employeeName: ME_NAME } = useIdentity();
  const [form, setForm] = useState({ clientName: "", clientNumber: "", leadSource: "", budget: "", feedback: "" });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  function set(k: keyof typeof form, v: string) { setForm(prev => ({ ...prev, [k]: v })); }
  const canSubmit = Object.values(form).every(v => v.trim());

  function handleSubmit() {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    addCRMRequest({ employeeId: ME_ID, employeeName: ME_NAME, date, ...form });
    setSubmitted(true);
    setSubmitting(false);
  }

  if (submitted) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center dark:border-emerald-900 dark:bg-emerald-950">
        <Check className="mx-auto mb-3 h-8 w-8 text-emerald-600 dark:text-emerald-400" />
        <p className="font-semibold text-emerald-800 dark:text-emerald-300">Request submitted!</p>
        <div className="mt-4 flex justify-center gap-3">
          <Button size="sm" onClick={() => { setForm({ clientName: "", clientNumber: "", leadSource: "", budget: "", feedback: "" }); setSubmitted(false); }}>
            <Plus className="h-3 w-3" /> Add Another
          </Button>
          <Button size="sm" variant="outline" onClick={onDone}>Done</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls}>Client Name *</label>
          <input type="text" value={form.clientName} onChange={e => set("clientName", e.target.value)} placeholder="Full name" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Client Number *</label>
          <input type="tel" value={form.clientNumber} onChange={e => set("clientNumber", e.target.value)} placeholder="+20 1XX XXX XXXX" className={inputCls} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls}>Lead Source *</label>
          <select value={form.leadSource} onChange={e => set("leadSource", e.target.value)} className={inputCls}>
            <option value="">Select source…</option>
            {LEAD_SOURCE_GROUPS.map(g => (
              <optgroup key={g.label} label={g.label}>
                {g.options.map(s => <option key={s} value={s}>{s}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Budget *</label>
          <input type="text" value={form.budget} onChange={e => set("budget", e.target.value)} placeholder="e.g. EGP 2,500,000" className={inputCls} />
        </div>
      </div>
      <div>
        <label className={labelCls}>Feedback *</label>
        <textarea rows={3} value={form.feedback} onChange={e => set("feedback", e.target.value)} placeholder="Client interest, notes, outcome…" className={`${inputCls} resize-none`} />
      </div>
      <div className="flex justify-end gap-3 border-t border-border pt-4">
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button onClick={handleSubmit} disabled={!canSubmit || submitting}>
          <Check className="h-4 w-4" /> Submit Request
        </Button>
      </div>
    </div>
  );
}
