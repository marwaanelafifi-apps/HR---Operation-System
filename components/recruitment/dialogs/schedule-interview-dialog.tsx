"use client";

import { useState } from "react";
import { X, CheckCircle2 } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { WAIcon } from "@/components/ui/wa-icon";
import { timeLabel, todayISO } from "@/lib/format";
import { logAuditEvent } from "@/lib/audit-log";
import { addInterview, logCandidateComm } from "@/lib/job-applications-store";
import type { JobApplication } from "@/lib/job-applications-store";
import { interviewInviteUrl } from "../shared";

// ── Schedule Interview modal ─────────────────────────────────────────────────

export function ScheduleInterviewModal({ app, employees, onClose }: {
  app: JobApplication;
  employees: { id: string; name: string; role: string }[];
  onClose: () => void;
}) {
  const identity = useIdentity();
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState("10:00");
  const [interviewerId, setInterviewerId] = useState("");
  const [addSecond, setAddSecond] = useState(false);
  const [date2, setDate2] = useState(todayISO());
  const [time2, setTime2] = useState("14:00");
  const [interviewerId2, setInterviewerId2] = useState("");
  const [scheduled, setScheduled] = useState<{ date: string; time: string; round: number } | null>(null);

  const interviewers = employees.filter(e =>
    ["CEO / Owner", "Sales Manager", "Operations Admin"].includes(e.role)
  );

  const nextRound = app.interviews.length + 1;

  function handleSchedule() {
    const interviewer = interviewers.find(e => e.id === interviewerId);
    if (!interviewer || !date || !time) return;
    addInterview(app.id, {
      date, time,
      interviewerId: interviewer.id,
      interviewerName: interviewer.name,
      round: nextRound,
      feedback: "",
      result: "Pending",
    }, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "interview_scheduled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview Round ${nextRound} scheduled`, details: `${app.fullName} · ${app.jobTitle} — ${date} ${time} with ${interviewer.name}` });

    if (addSecond) {
      const interviewer2 = interviewers.find(e => e.id === interviewerId2);
      if (interviewer2 && date2 && time2) {
        addInterview(app.id, {
          date: date2, time: time2,
          interviewerId: interviewer2.id,
          interviewerName: interviewer2.name,
          round: nextRound + 1,
          feedback: "",
          result: "Pending",
        }, identity.employeeName);
        logAuditEvent({ category: "recruitment", action: "interview_scheduled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview Round ${nextRound + 1} scheduled`, details: `${app.fullName} · ${app.jobTitle} — ${date2} ${time2} with ${interviewer2.name}` });
      }
    }
    setScheduled({ date, time, round: nextRound });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">Schedule Interview — Round {nextRound}</h3>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100"><X className="h-5 w-5 text-slate-400" /></button>
        </div>
        <p className="mb-4 text-sm text-slate-500">for <span className="font-medium text-slate-700">{app.fullName}</span></p>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Date *</label>
              <input type="date" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={date} onChange={e => setDate(e.target.value)} min={todayISO()} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Time *</label>
              <input type="time" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={time} onChange={e => setTime(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Interviewer *</label>
            <select className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={interviewerId} onChange={e => setInterviewerId(e.target.value)}>
              <option value="">Select interviewer...</option>
              {interviewers.map(e => <option key={e.id} value={e.id}>{e.name} ({e.role})</option>)}
            </select>
          </div>

          {/* Add second interview option */}
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={addSecond} onChange={e => setAddSecond(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-700" />
            <span className="text-sm text-slate-700">Also schedule a second interview (Round {nextRound + 1})</span>
          </label>

          {addSecond && (
            <div className="rounded-xl bg-slate-50 p-4 space-y-3">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Round {nextRound + 1}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Date</label>
                  <input type="date" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={date2} onChange={e => setDate2(e.target.value)} min={todayISO()} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Time</label>
                  <input type="time" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={time2} onChange={e => setTime2(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Interviewer</label>
                <select className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={interviewerId2} onChange={e => setInterviewerId2(e.target.value)}>
                  <option value="">Select interviewer...</option>
                  {interviewers.map(e => <option key={e.id} value={e.id}>{e.name} ({e.role})</option>)}
                </select>
              </div>
            </div>
          )}

          {!scheduled ? (
            <button onClick={handleSchedule} disabled={!interviewerId || !date || !time}
              className="w-full rounded-xl bg-brand-700 py-2.5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50">
              Schedule Interview{addSecond ? "s" : ""}
            </button>
          ) : (
            <div className="space-y-3 rounded-xl bg-emerald-50 p-4 dark:bg-emerald-950/20">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
                  Interview scheduled for {new Date(`${scheduled.date}T${scheduled.time}`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })} at {timeLabel(scheduled.time)}
                </p>
              </div>
              {app.phone && (
                <button
                  onClick={() => {
                    window.open(interviewInviteUrl(app, scheduled.date, scheduled.time, scheduled.round), "_blank", "noopener,noreferrer");
                    logCandidateComm(app.id, { type: "interview_invite", label: `Round ${scheduled.round} interview invite — ${new Date(`${scheduled.date}T12:00:00`).toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" })} at ${timeLabel(scheduled.time)}`, sentAt: new Date().toISOString(), sentByName: identity.employeeName });
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
                >
                  <WAIcon className="h-4 w-4" /> Send interview invite on WhatsApp
                </button>
              )}
              <button onClick={onClose} className="w-full rounded-xl border border-slate-200 bg-white py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-transparent dark:text-slate-200">
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
