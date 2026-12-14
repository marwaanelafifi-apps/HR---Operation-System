"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addDailyTask, type RotationTaskData } from "@/lib/crm-store";
import { loadActions, loadLeads } from "@/lib/leads-store";
import { loadEmployees } from "@/lib/employees-store";
import { useIdentity } from "@/components/identity-context";
import { inputCls, labelCls } from "./task-form-styles";

export function RotationTaskForm({ date, onDone }: { date: string; onDone: () => void }) {
  const { employeeId: ME_ID, employeeName: ME_NAME } = useIdentity();
  const salesTeam = loadEmployees().filter(e => e.department === "Sales" && e.id !== ME_ID);
  const [selected, setSelected] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [autoDetected, setAutoDetected] = useState<{ peerId: string; peerName: string; leadName: string }[]>([]);
  const [noRotations, setNoRotations] = useState(false);
  const [noRotationsReason, setNoRotationsReason] = useState("");
  const startedAt = useRef(Date.now());

  const freshLeadsCount = loadLeads().filter(l => l.status === "Fresh" && l.assignedToId == null).length;

  useEffect(() => {
    const actions = loadActions().filter(a =>
      a.createdById === ME_ID &&
      a.actionType === "Rotation Fresh Leads" &&
      a.createdAt.startsWith(date),
    );
    if (actions.length === 0) return;
    const leads = loadLeads();
    const detected: { peerId: string; peerName: string; leadName: string }[] = [];
    const peerIds = new Set<string>();
    actions.forEach(a => {
      const lead = leads.find(l => l.id === a.leadId);
      if (lead?.assignedToId && lead.assignedToId !== ME_ID && lead.assignedToName) {
        detected.push({ peerId: lead.assignedToId, peerName: lead.assignedToName, leadName: lead.clientName });
        peerIds.add(lead.assignedToId);
      }
    });
    if (peerIds.size === 0) return;
    setAutoDetected(detected);
    setSelected(Array.from(peerIds));
    const peerNames = Array.from(peerIds).map(id => detected.find(d => d.peerId === id)?.peerName).filter(Boolean);
    setNotes(`Auto-detected from today's CRM actions: rotated ${detected.length} lead${detected.length > 1 ? "s" : ""} to ${peerNames.join(", ")}.`);
  }, [date, ME_ID]);

  function toggle(id: string) {
    setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }

  const canSubmit = noRotations ? noRotationsReason.trim().length > 0 : selected.length > 0;

  function handleSubmit() {
    if (!canSubmit) return;
    const data: RotationTaskData = noRotations
      ? { rotatedWithIds: [], rotatedWithNames: [], notes: `No rotations today — ${noRotationsReason.trim()}` }
      : {
          rotatedWithIds: selected,
          rotatedWithNames: salesTeam.filter(e => selected.includes(e.id)).map(e => e.name),
          notes,
        };
    addDailyTask({ employeeId: ME_ID, employeeName: ME_NAME, date, taskType: "rotation", data, durationSeconds: Math.round((Date.now() - startedAt.current) / 1000) });
    onDone();
  }

  const NO_ROTATION_REASONS = [
    "No fresh leads in pipeline today",
    "On leave / vacation",
    "Slow day — focused on existing clients",
    "Other (specify below)",
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {autoDetected.length > 0
            ? "Auto-filled from today's lead rotation actions. Review and confirm."
            : "Select team members who rotated with you today, or mark as no rotations."}
        </p>
        {freshLeadsCount > 0 && (
          <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
            {freshLeadsCount} fresh lead{freshLeadsCount !== 1 ? "s" : ""} available
          </span>
        )}
      </div>

      {autoDetected.length > 0 && !noRotations && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/30">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Detected from CRM actions</p>
          <ul className="space-y-0.5 text-xs text-emerald-800 dark:text-emerald-200">
            {autoDetected.map((d, i) => (
              <li key={i}>• <b>{d.leadName}</b> rotated to <b>{d.peerName}</b></li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-xl border border-brand-100 bg-brand-25 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/50">
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={noRotations}
            onChange={e => { setNoRotations(e.target.checked); if (e.target.checked) setSelected([]); }}
            className="mt-0.5 h-4 w-4 rounded accent-brand-700" />
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">No rotations today</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Mark the task done with a reason — no deduction.</p>
          </div>
        </label>
        {noRotations && (
          <div className="mt-3 flex flex-col gap-2 pl-7">
            {NO_ROTATION_REASONS.map(r => (
              <label key={r} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input type="radio" name="no-rot-reason" value={r}
                  checked={noRotationsReason === r || (r === "Other (specify below)" && noRotationsReason.length > 0 && !NO_ROTATION_REASONS.slice(0, -1).includes(noRotationsReason))}
                  onChange={() => setNoRotationsReason(r === "Other (specify below)" ? "" : r)}
                  className="accent-brand-700" />
                {r}
              </label>
            ))}
            <textarea rows={2} value={NO_ROTATION_REASONS.slice(0, -1).includes(noRotationsReason) ? "" : noRotationsReason}
              onChange={e => setNoRotationsReason(e.target.value)}
              placeholder="Add details (required if Other)…"
              className={`${inputCls} resize-none text-xs mt-1`} />
          </div>
        )}
      </div>

      {!noRotations && (
        <>
          <div>
            <p className={labelCls}>Rotated with</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {salesTeam.map(emp => (
                <label key={emp.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${selected.includes(emp.id) ? "border-brand-700 bg-brand-50 dark:border-brand-600 dark:bg-brand-900" : "border-brand-100 bg-white hover:border-brand-200 dark:border-slate-700 dark:bg-slate-900"}`}>
                  <input type="checkbox" checked={selected.includes(emp.id)} onChange={() => toggle(emp.id)} className="h-4 w-4 rounded accent-brand-700" />
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100"><bdi>{emp.name}</bdi></p>
                    <p className="text-xs text-slate-400">{emp.role}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>
          <div>
            <label className={labelCls}>Notes</label>
            <textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)}
              placeholder="Any notes about today's rotation…"
              className={`${inputCls} resize-none`} />
          </div>
        </>
      )}

      <div className="flex justify-end gap-3 border-t border-border pt-4">
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button onClick={handleSubmit} disabled={!canSubmit}>
          <Check className="h-4 w-4" /> Mark Complete
        </Button>
      </div>
      {!canSubmit && !noRotations && (
        <p className="text-center text-xs text-rose-500">Select at least one team member to complete rotation</p>
      )}
    </div>
  );
}
