"use client";

import { useState } from "react";
import { CalendarDays, Phone, PhoneOff, RefreshCw, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Lead, LeadActionType, LeadsIdentity,
  addAction, assignLead, updateLead,
  getLeadActions,
} from "@/lib/leads-store";
import { addVisit } from "@/lib/requests-store";
import { fmtTimeShort, fmtWeekdayDateYear, todayISO } from "@/lib/format";
import { DatePicker } from "@/components/ui/date-picker";
import { loadEmployees } from "@/lib/employees-store";

export const ACTION_TYPE_META: Record<LeadActionType, { Icon: React.ElementType; desc: string; autoAnswered: boolean }> = {
  "No Answer":            { Icon: PhoneOff,     desc: "Client didn't pick up",          autoAnswered: false },
  "No Answer At All":     { Icon: PhoneOff,     desc: "No response on any channel",     autoAnswered: false },
  "Follow up":            { Icon: Phone,        desc: "Called — client responded",      autoAnswered: true  },
  "Follow up to meeting": { Icon: CalendarDays, desc: "Client confirmed meeting",       autoAnswered: true  },
  "Rotation Fresh Leads": { Icon: RefreshCw,    desc: "Rotate to new leads pool",       autoAnswered: false },
  "Meeting":              { Icon: Users,        desc: "Held client meeting",            autoAnswered: true  },
};

export function AddActionModal({ lead, identity, onDone, onClose, onFirstAction }: { lead: Lead; identity: LeadsIdentity; onDone: () => void; onClose: () => void; onFirstAction?: () => void }) {
  const [employees] = useState(() => loadEmployees());
  const [actionType, setActionType] = useState<LeadActionType | "">("");
  const [answered, setAnswered]     = useState(false);
  const [stageDate, setStageDate]   = useState("");
  const [comment, setComment]       = useState("");
  const [errors, setErrors]         = useState<Record<string, string>>({});

  const [mtgDate, setMtgDate]         = useState(todayISO());
  const [mtgTime, setMtgTime]         = useState("10:00");
  const [mtgZone, setMtgZone]         = useState("");
  const [mtgLocation, setMtgLocation] = useState("");
  const [mtgProject, setMtgProject]   = useState(lead.project || "");

  const [rotateToId, setRotateToId] = useState("");

  const isMeeting  = actionType === "Meeting";
  const isRotation = actionType === "Rotation Fresh Leads";

  const rotationTargets = employees.filter(e =>
    e.status !== "Inactive" &&
    (e.role === "Broker" || e.role === "Sales Manager") &&
    e.id !== lead.assignedToId &&
    e.id !== identity.employeeId,
  );

  function pickType(t: LeadActionType) {
    setActionType(t);
    setAnswered(ACTION_TYPE_META[t].autoAnswered);
    setErrors(p => ({ ...p, actionType: "" }));
  }

  function quickDate(offsetH: number, atNine?: boolean) {
    const now = new Date();
    if (atNine) { now.setDate(now.getDate() + offsetH); now.setHours(9, 0, 0, 0); }
    else now.setHours(now.getHours() + offsetH);
    setStageDate(now.toISOString().slice(0, 16));
    setErrors(p => ({ ...p, stageDate: "" }));
  }

  function save() {
    const e: Record<string, string> = {};
    if (!actionType) e.actionType = "Select an action type";
    if (isMeeting) {
      if (!mtgDate)             e.mtgDate     = "Set a meeting date";
      if (!mtgZone.trim())      e.mtgZone     = "Enter zone / area";
      if (!mtgLocation.trim())  e.mtgLocation = "Enter meeting location";
    } else if (isRotation) {
      if (!rotateToId) e.rotateTo = "Select a team member to rotate the lead to";
    } else {
      if (!stageDate)      e.stageDate = "Set a next-action date";
    }
    if (!comment.trim()) e.comment = "Add a comment";
    if (Object.keys(e).length) { setErrors(e); return; }

    const actionStageDate = isMeeting
      ? new Date(`${mtgDate}T${mtgTime}`).toISOString()
      : isRotation
        ? new Date().toISOString()
        : new Date(stageDate).toISOString();

    if (isMeeting) {
      addVisit({
        employeeName: identity.employeeName, employeeRole: identity.employeeRole,
        clientName: lead.clientName, clientNumber: lead.clientNumber,
        date: mtgDate, time: mtgTime, zone: mtgZone,
        projectName: mtgProject, meetingLocation: mtgLocation,
        notes: comment.trim(), leadId: lead.id,
      });
    }

    const isFirst = getLeadActions(lead.id).length === 0;

    addAction({
      leadId: lead.id, actionType: actionType as LeadActionType,
      stageDate: actionStageDate, answered, comment: comment.trim(),
      createdById: identity.employeeId, createdByName: identity.employeeName,
    });
    if (lead.assignmentUrgent) updateLead(lead.id, { assignmentUrgent: undefined, assignmentViewed: undefined });

    if (isRotation) {
      const target = rotationTargets.find(r => r.id === rotateToId);
      if (target) {
        assignLead(lead.id, target.id, target.name, identity.employeeId, identity.employeeName);
      }
    }

    onDone();
    if (isFirst) onFirstAction?.();
    onClose();
  }

  const selectedMeta = actionType ? ACTION_TYPE_META[actionType] : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl dark:bg-slate-900 max-h-[90vh] overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-700">
          <div>
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
              {isMeeting ? "Log Meeting" : "Log Action"}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">{lead.clientName} · {lead.clientNumber}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-700">
            <X className="h-4 w-4 text-slate-400" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="flex flex-col gap-5 p-5">
            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                Action Type <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.entries(ACTION_TYPE_META) as [LeadActionType, typeof ACTION_TYPE_META[LeadActionType]][]).map(([type, meta]) => {
                  const sel = actionType === type;
                  return (
                    <button key={type} onClick={() => pickType(type)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border p-3 text-left transition-all",
                        sel
                          ? "border-brand-700 bg-brand-25 shadow-sm dark:border-brand-300 dark:bg-brand-900/50"
                          : "border-slate-200 hover:border-brand-100 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                      )}>
                      <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors",
                        sel ? "bg-brand-700 dark:bg-brand-300" : "bg-slate-100 dark:bg-slate-700")}>
                        <meta.Icon className={cn("h-4 w-4", sel ? "text-white dark:text-brand-900" : "text-slate-500 dark:text-slate-300")} />
                      </div>
                      <div className="min-w-0">
                        <p className={cn("text-xs font-semibold leading-tight", sel ? "text-brand-700 dark:text-brand-300" : "text-slate-700 dark:text-slate-200")}>{type}</p>
                        <p className="mt-0.5 text-[10px] text-slate-400 leading-tight">{meta.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
              {errors.actionType && <p className="mt-1.5 text-xs text-rose-500">{errors.actionType}</p>}
            </div>

            {actionType && !isMeeting && (
              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Client answered?</p>
                  <p className="text-[10px] text-slate-400">{answered ? "Yes — client responded" : "No — no response received"}</p>
                </div>
                <button onClick={() => setAnswered(!answered)}
                  className={cn("relative h-6 w-11 rounded-full transition-colors", answered ? "bg-brand-700" : "bg-slate-300 dark:bg-slate-600")}>
                  <span className={cn("absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform", answered && "translate-x-5")} />
                </button>
              </div>
            )}

            {isMeeting && (
              <div className="flex flex-col gap-4 rounded-xl border border-brand-100 bg-brand-25 p-4 dark:border-slate-700 dark:bg-slate-800/50">
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">Meeting Details</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Date <span className="text-rose-500">*</span></label>
                    <DatePicker value={mtgDate} onChange={v => { setMtgDate(v); setErrors(p => ({ ...p, mtgDate: "" })); }}
                      ariaLabel="Meeting date" />
                    {errors.mtgDate && <p className="mt-1 text-[11px] text-rose-500">{errors.mtgDate}</p>}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Time</label>
                    <input type="time" value={mtgTime} onChange={e => setMtgTime(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Zone / Area <span className="text-rose-500">*</span></label>
                  <input value={mtgZone} onChange={e => { setMtgZone(e.target.value); setErrors(p => ({ ...p, mtgZone: "" })); }}
                    placeholder="e.g. New Cairo, 6th of October"
                    className={cn("w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700/30 dark:bg-slate-800 dark:text-slate-100",
                      errors.mtgZone ? "border-rose-400" : "border-slate-200 dark:border-slate-700")} />
                  {errors.mtgZone && <p className="mt-1 text-[11px] text-rose-500">{errors.mtgZone}</p>}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Meeting Location <span className="text-rose-500">*</span></label>
                  <input value={mtgLocation} onChange={e => { setMtgLocation(e.target.value); setErrors(p => ({ ...p, mtgLocation: "" })); }}
                    placeholder="Exact address or landmark"
                    className={cn("w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700/30 dark:bg-slate-800 dark:text-slate-100",
                      errors.mtgLocation ? "border-rose-400" : "border-slate-200 dark:border-slate-700")} />
                  {errors.mtgLocation && <p className="mt-1 text-[11px] text-rose-500">{errors.mtgLocation}</p>}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Project</label>
                  <input value={mtgProject} onChange={e => setMtgProject(e.target.value)}
                    placeholder="Project shown to client"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
                </div>
              </div>
            )}

            {isRotation && (
              <div className="flex flex-col gap-3 rounded-xl border border-brand-100 bg-brand-25 p-4 dark:border-slate-700 dark:bg-slate-800/50">
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">Rotate To</p>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Team member <span className="text-rose-500">*</span></label>
                  <select value={rotateToId}
                    onChange={e => { setRotateToId(e.target.value); setErrors(p => ({ ...p, rotateTo: "" })); }}
                    className={cn("w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700/30 dark:bg-slate-800 dark:text-slate-100",
                      errors.rotateTo ? "border-rose-400" : "border-slate-200 dark:border-slate-700")}>
                    <option value="">Select team member…</option>
                    {rotationTargets.map(r => (
                      <option key={r.id} value={r.id}>{r.name} — {r.role}</option>
                    ))}
                  </select>
                  {errors.rotateTo && <p className="mt-1 text-[11px] text-rose-500">{errors.rotateTo}</p>}
                  {rotationTargets.length === 0 && (
                    <p className="mt-1 text-[11px] text-slate-400">No eligible team members to rotate to.</p>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                  The lead will be reassigned to this team member immediately.
                </p>
              </div>
            )}

            {!isMeeting && !isRotation && actionType && (
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  Next Action Date <span className="text-rose-500">*</span>
                </label>
                <input type="datetime-local" value={stageDate}
                  onChange={e => { setStageDate(e.target.value); setErrors(p => ({ ...p, stageDate: "" })); }}
                  className={cn("w-full rounded-xl border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700/30 dark:bg-slate-800 dark:text-slate-100",
                    errors.stageDate ? "border-rose-400" : "border-slate-200 dark:border-slate-700")} />
                {stageDate && !errors.stageDate && <p className="mt-1 text-xs text-muted">{fmtWeekdayDateYear(stageDate.slice(0, 10))} at {fmtTimeShort(stageDate)}</p>}
                {errors.stageDate && <p className="mt-1 text-xs text-rose-500">{errors.stageDate}</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {([["In 1 hour", 1, false], ["In 2 hours", 2, false], ["Tomorrow 9am", 1, true], ["Next week", 7, true]] as [string, number, boolean][]).map(([l, h, nine]) => (
                    <button key={l} onClick={() => quickDate(h, nine)}
                      className="rounded-full border border-brand-100 bg-brand-25 px-3 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50 dark:border-slate-700 dark:bg-slate-800 dark:text-brand-300 dark:hover:bg-slate-700">{l}</button>
                  ))}
                </div>
              </div>
            )}

            {actionType && (
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  {isMeeting ? "Outcome / Notes" : "Comment"} <span className="text-rose-500">*</span>
                </label>
                <textarea rows={3} value={comment}
                  onChange={e => { setComment(e.target.value); setErrors(p => ({ ...p, comment: "" })); }}
                  placeholder={isMeeting ? "e.g. client interested, showed unit A3, follow-up call scheduled…" : (selectedMeta ? `e.g. ${selectedMeta.desc.toLowerCase()}…` : "Write your comment…")}
                  className={cn("w-full resize-none rounded-xl border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700/30 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500",
                    errors.comment ? "border-rose-400" : "border-slate-200 dark:border-slate-700")} />
                {errors.comment && <p className="mt-1 text-xs text-rose-500"><bdi>{errors.comment}</bdi></p>}
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4 dark:border-slate-700">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} className="bg-brand-700 hover:bg-brand-800 text-white">
            {actionType ? `Log ${actionType}` : "Save Action"}
          </Button>
        </div>
      </div>
    </div>
  );
}
