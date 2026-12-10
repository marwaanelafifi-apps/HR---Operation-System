"use client";

import { useState } from "react";
import { Lock, Plus, Trash2, X } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { WAIcon } from "@/components/ui/wa-icon";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { todayISO } from "@/lib/format";
import { logAuditEvent } from "@/lib/audit-log";
import { addExam, logCandidateComm } from "@/lib/job-applications-store";
import type { JobApplication } from "@/lib/job-applications-store";
import { examInviteUrl } from "../shared";

// ── Schedule Exam modal ──────────────────────────────────────────────────────

export function ScheduleExamModal({ app, onClose }: { app: JobApplication; onClose: () => void }) {
  const identity = useIdentity();
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState("10:00");
  const [questions, setQuestions] = useState<string[]>([""]);
  const [lockEnabled, setLockEnabled] = useState(true);
  const [allowedExits, setAllowedExits] = useState(1);
  const canSchedule = !!title.trim() && !!date && !!time && questions.some(q => q.trim());

  function handleSchedule(sendOnWhatsApp: boolean) {
    if (!canSchedule) return;
    const exam = addExam(app.id, {
      title: title.trim(),
      instructions: instructions.trim(),
      questions: questions.filter(q => q.trim()).map(q => ({ question: q.trim() })),
      scheduledAt: `${date}T${time}:00`,
      notes: "",
      lockEnabled,
      allowedExits,
    }, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "exam_scheduled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Exam scheduled: ${title.trim()}`, details: `${app.fullName} · ${app.jobTitle} — ${date} ${time}` });
    if (sendOnWhatsApp && app.phone) {
      window.open(examInviteUrl(app, exam), "_blank", "noopener,noreferrer");
      logCandidateComm(app.id, { type: "exam_link", label: `Exam link sent — "${title.trim()}" on ${new Date(`${date}T12:00:00`).toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" })}`, sentAt: new Date().toISOString(), sentByName: identity.employeeName });
    }
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">Schedule Exam</h3>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100"><X className="h-5 w-5 text-slate-400" /></button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Exam Title *</label>
            <input className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Sales Assessment" />
          </div>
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
            <label className="mb-1 block text-xs font-semibold text-slate-600">Instructions</label>
            <textarea
              className="w-full min-h-[80px] resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700"
              value={instructions} onChange={e => setInstructions(e.target.value)}
              placeholder="Exam instructions for the candidate..."
            />
          </div>
          <div>
            <label className="mb-2 block text-xs font-semibold text-slate-600">Questions *</label>
            <div className="space-y-2">
              {questions.map((q, i) => (
                <div key={i} className="flex gap-2">
                  <span className="mt-2 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-600">{i + 1}</span>
                  <input className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={q} onChange={e => setQuestions(prev => { const n = [...prev]; n[i] = e.target.value; return n; })} placeholder={`Question ${i + 1}`} />
                  {questions.length > 1 && (
                    <button type="button" onClick={() => setQuestions(prev => prev.filter((_, j) => j !== i))} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setQuestions(prev => [...prev, ""])}
              className="mt-2 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-700/5 transition">
              <Plus className="h-3.5 w-3.5" /> Add Question
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" checked={lockEnabled} onChange={e => setLockEnabled(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-700" />
              <span>
                <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"><Lock className="h-3.5 w-3.5 text-brand-700" /> Anti-cheating lock</span>
                <span className="mt-0.5 block text-xs leading-5 text-slate-500">
                  Lock the exam and auto-submit the answers if the candidate leaves the exam page (switches app, minimizes, locks the phone, exits full screen or reloads). Every exit is logged either way.
                </span>
              </span>
            </label>
            {lockEnabled && (
              <div className="mt-3 pl-7">
                <label htmlFor="allowed-exits" className="mb-1 block text-xs font-semibold text-slate-600">Warnings before locking</label>
                <select id="allowed-exits" value={allowedExits} onChange={e => setAllowedExits(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700">
                  <option value={0}>None: lock on the first exit</option>
                  <option value={1}>1 warning, then lock (recommended)</option>
                  <option value={2}>2 warnings, then lock</option>
                  <option value={3}>3 warnings, then lock</option>
                </select>
              </div>
            )}
          </div>
          <div className="space-y-2 border-t border-slate-100 pt-4">
            {app.phone && (
              <button onClick={() => handleSchedule(true)} disabled={!canSchedule}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
                <WAIcon className="h-4 w-4" /> Schedule &amp; Send on WhatsApp
              </button>
            )}
            {app.phone && <PrototypeLinkNote />}
            <button onClick={() => handleSchedule(false)} disabled={!canSchedule}
              className={`w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50 ${app.phone
                ? "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                : "bg-brand-700 text-white hover:bg-brand-800"}`}>
              {app.phone ? "Schedule only (don't send)" : "Schedule Exam"}
            </button>
            {app.phone && (
              <p className="text-center text-xs text-slate-500">
                WhatsApp opens a chat with {app.phone} with the exam title, date, time and link ready to send.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
