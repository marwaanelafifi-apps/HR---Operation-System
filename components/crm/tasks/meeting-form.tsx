"use client";

import { useState } from "react";
import { Check, Lock, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addVisit } from "@/lib/requests-store";
import { loadWorkSchedule } from "@/lib/work-schedule";
import { useIdentity } from "@/components/identity-context";
import { inputCls, labelCls } from "./task-form-styles";

export function MeetingForm({ date, onDone, onCancel }: { date: string; onDone: () => void; onCancel: () => void }) {
  const { employeeName: ME_NAME, employeeRole: ME_ROLE } = useIdentity();
  const [form, setForm] = useState({ clientName: "", clientNumber: "", projectName: "", meetingLocation: "", notes: "" });
  const [submitted, setSubmitted] = useState(false);
  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  const schedule = loadWorkSchedule();
  const daySchedule = schedule.days[now.getDay()];
  const isAfterHours = daySchedule && !daySchedule.isOff
    ? now.getHours() > daySchedule.endHour ||
      (now.getHours() === daySchedule.endHour && now.getMinutes() >= daySchedule.endMinute)
    : false;

  function set(k: keyof typeof form, v: string) { setForm(prev => ({ ...prev, [k]: v })); }
  const canSubmit = form.clientName.trim() && form.projectName.trim();

  function handleSubmit() {
    if (!canSubmit) return;
    addVisit({
      employeeName: ME_NAME,
      employeeRole: ME_ROLE,
      clientName: form.clientName.trim(),
      clientNumber: form.clientNumber.trim(),
      date,
      time: timeStr,
      zone: "Office",
      projectName: form.projectName.trim(),
      meetingLocation: form.meetingLocation.trim() || "Office",
      notes: form.notes.trim(),
    });
    setSubmitted(true);
  }

  if (isAfterHours) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center dark:border-amber-900 dark:bg-amber-950">
        <Lock className="mx-auto mb-3 h-8 w-8 text-amber-500 dark:text-amber-400" />
        <p className="font-semibold text-amber-800 dark:text-amber-300">Working hours have ended</p>
        <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">New meetings can no longer be logged for today.</p>
        <div className="mt-4 flex justify-center">
          <Button size="sm" variant="outline" onClick={onCancel}>Close</Button>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center dark:border-emerald-900 dark:bg-emerald-950">
        <Check className="mx-auto mb-3 h-8 w-8 text-emerald-600 dark:text-emerald-400" />
        <p className="font-semibold text-emerald-800 dark:text-emerald-300">Meeting logged!</p>
        <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">Pending approval from manager.</p>
        <div className="mt-4 flex justify-center gap-3">
          <Button size="sm" onClick={() => { setForm({ clientName: "", clientNumber: "", projectName: "", meetingLocation: "", notes: "" }); setSubmitted(false); }}>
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
          <label className={labelCls}>Client Number</label>
          <input type="tel" value={form.clientNumber} onChange={e => set("clientNumber", e.target.value)} placeholder="+20 1XX XXX XXXX" className={inputCls} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls}>Project Name *</label>
          <input type="text" value={form.projectName} onChange={e => set("projectName", e.target.value)} placeholder="e.g. Marassi North Coast" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Location</label>
          <input type="text" value={form.meetingLocation} onChange={e => set("meetingLocation", e.target.value)} placeholder="Office / site / client office…" className={inputCls} />
        </div>
      </div>
      <div>
        <label className={labelCls}>Notes</label>
        <textarea rows={3} value={form.notes} onChange={e => set("notes", e.target.value)} placeholder="Client interest, outcome, follow-up…" className={`${inputCls} resize-none`} />
      </div>
      <p className="text-xs text-slate-400">Time logged automatically as {timeStr}. Requires manager approval.</p>
      <div className="flex justify-end gap-3 border-t border-border pt-4">
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button onClick={handleSubmit} disabled={!canSubmit}>
          <Check className="h-4 w-4" /> Log Meeting
        </Button>
      </div>
    </div>
  );
}
