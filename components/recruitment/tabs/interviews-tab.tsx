"use client";

import { useMemo, useState } from "react";
import { Calendar, User, X } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { WAIcon } from "@/components/ui/wa-icon";
import { loadEmployees } from "@/lib/employees-store";
import { loadOffice } from "@/lib/office-location";
import { friendlyDate, timeLabel, todayISO } from "@/lib/format";
import { logAuditEvent } from "@/lib/audit-log";
import { addInterview, completeInterview, rescheduleInterview, cancelInterview, recordNotAttended, logCandidateComm } from "@/lib/job-applications-store";
import type { JobApplication } from "@/lib/job-applications-store";

// ── Interviews tab ───────────────────────────────────────────────────────────

export function InterviewsTab({ app }: { app: JobApplication; employeeName: string }) {
  const identity = useIdentity();
  const [feedbackFor, setFeedbackFor] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [result, setResult] = useState<"Passed" | "Failed">("Passed");
  const [rating, setRating] = useState(0);
  const [recommendation, setRecommendation] = useState<"Hire" | "Hold" | "No Hire">("Hire");
  const [showNextIv, setShowNextIv] = useState<string | null>(null);
  const [nextDate, setNextDate] = useState(todayISO());
  const [nextTime, setNextTime] = useState("10:00");
  const [nextInterviewerId, setNextInterviewerId] = useState("");
  const [scheduledWA, setScheduledWA] = useState<{ round: number; date: string; time: string; interviewerName: string } | null>(null);
  const [rescheduleFor, setRescheduleFor] = useState<string | null>(null);
  const [rsDate, setRsDate] = useState(todayISO());
  const [rsTime, setRsTime] = useState("10:00");
  const [cancelFor, setCancelFor] = useState<string | null>(null);
  const [rescheduleWA, setRescheduleWA] = useState<{ round: number; date: string; time: string } | null>(null);
  const [cancelWA, setCancelWA] = useState<{ round: number } | null>(null);
  const employees = useMemo(() => loadEmployees(), []);
  const interviewers = useMemo(() => employees.filter(e =>
    ["CEO / Owner", "Sales Manager", "Operations Admin"].includes(e.role)
  ), [employees]);

  function handleReschedule(iv: { id: string; round: number }) {
    if (!rsDate || !rsTime) return;
    rescheduleInterview(app.id, iv.id, rsDate, rsTime, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "interview_rescheduled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview Round ${iv.round} rescheduled to ${rsDate} ${rsTime}`, details: app.jobTitle });
    setRescheduleWA({ round: iv.round, date: rsDate, time: rsTime });
    setRescheduleFor(null);
  }

  function handleCancel(iv: { id: string; round: number }) {
    cancelInterview(app.id, iv.id, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "interview_cancelled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview Round ${iv.round} cancelled`, details: app.jobTitle });
    setCancelWA({ round: iv.round });
    setCancelFor(null);
  }

  function sendRescheduleWA() {
    if (!rescheduleWA) return;
    const firstName = app.fullName.split(" ")[0];
    const dateStr = new Date(rescheduleWA.date + "T12:00:00").toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" });
    const officeName = loadOffice().name;
    const msg = `Hi ${firstName},\n\nYour Round ${rescheduleWA.round} interview for ${app.jobTitle} has been rescheduled:\n\n📅 ${dateStr}\n⏰ ${timeLabel(rescheduleWA.time)}\n📍 ${officeName}\n\nSorry for any inconvenience. Please confirm you can make the new time.`;
    const waNum = (app.phone || "").replace(/\D/g, "");
    const intl = waNum.startsWith("0") ? `20${waNum.slice(1)}` : waNum;
    window.open(`https://api.whatsapp.com/send?${intl ? `phone=${intl}&` : ""}text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
    logCandidateComm(app.id, { type: "interview_invite", label: `Round ${rescheduleWA.round} reschedule notice — ${dateStr} at ${timeLabel(rescheduleWA.time)}`, sentAt: new Date().toISOString(), sentByName: identity.employeeName });
    setRescheduleWA(null);
  }

  function sendCancelWA() {
    if (!cancelWA) return;
    const firstName = app.fullName.split(" ")[0];
    const msg = `Hi ${firstName},\n\nWe regret to inform you that your Round ${cancelWA.round} interview for the ${app.jobTitle} position has been cancelled.\n\nWe will be in touch regarding next steps. Thank you for your understanding.`;
    const waNum = (app.phone || "").replace(/\D/g, "");
    const intl = waNum.startsWith("0") ? `20${waNum.slice(1)}` : waNum;
    window.open(`https://api.whatsapp.com/send?${intl ? `phone=${intl}&` : ""}text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
    logCandidateComm(app.id, { type: "other", label: `Round ${cancelWA.round} interview cancellation notice sent`, sentAt: new Date().toISOString(), sentByName: identity.employeeName });
    setCancelWA(null);
  }

  function handleComplete(interviewId: string) {
    completeInterview(app.id, interviewId, feedback, result, rating || undefined, recommendation, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "interview_completed", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview completed: ${result} · ${recommendation}${rating ? ` · ${rating}/5` : ""}`, details: `${app.fullName} · ${app.jobTitle}${feedback ? ` — "${feedback}"` : ""}` });
    setFeedbackFor(null);
    setFeedback("");
    setRating(0);
    setRecommendation("Hire");
  }

  function handleScheduleNext(afterRound: number) {
    const interviewer = interviewers.find(e => e.id === nextInterviewerId);
    if (!interviewer || !nextDate || !nextTime) return;
    addInterview(app.id, {
      date: nextDate, time: nextTime,
      interviewerId: interviewer.id,
      interviewerName: interviewer.name,
      round: afterRound + 1,
      feedback: "",
      result: "Pending",
    }, identity.employeeName);
    logAuditEvent({ category: "recruitment", action: "interview_scheduled", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview Round ${afterRound + 1} scheduled`, details: `${app.fullName} · ${app.jobTitle} — ${nextDate} ${nextTime} with ${interviewer.name}` });
    setScheduledWA({ round: afterRound + 1, date: nextDate, time: nextTime, interviewerName: interviewer.name });
    setShowNextIv(null);
    setNextInterviewerId("");
  }

  function sendInterviewWA() {
    if (!scheduledWA) return;
    const firstName = app.fullName.split(" ")[0];
    const dateStr = new Date(scheduledWA.date + "T12:00:00").toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" });
    const officeName = loadOffice().name;
    const msg = `Hi ${firstName},\n\nWe're confirming your Round ${scheduledWA.round} interview for the ${app.jobTitle} position:\n\n📅 ${dateStr}\n⏰ ${timeLabel(scheduledWA.time)}\n👤 With: ${scheduledWA.interviewerName}\n📍 ${officeName}\n\nPlease confirm your attendance. Looking forward to meeting you!`;
    const waNum = (app.phone || "").replace(/\D/g, "");
    const intl = waNum.startsWith("0") ? `20${waNum.slice(1)}` : waNum;
    const url = `https://api.whatsapp.com/send?${intl ? `phone=${intl}&` : ""}text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    logCandidateComm(app.id, { type: "interview_invite", label: `Round ${scheduledWA.round} interview invite — ${dateStr} at ${timeLabel(scheduledWA.time)}`, sentAt: new Date().toISOString(), sentByName: identity.employeeName });
  }

  if (app.interviews.length === 0) {
    return (
      <div className="rounded-xl bg-white py-16 text-center shadow-sm">
        <Calendar className="mx-auto mb-3 h-10 w-10 text-slate-300" />
        <p className="text-sm font-semibold text-slate-500">No interviews scheduled yet</p>
      </div>
    );
  }

  const lastIv = app.interviews[app.interviews.length - 1];
  const canAddNext = lastIv.result === "Passed";

  return (
    <div className="space-y-3">
      {/* WA invite banner after scheduling a new round */}
      {scheduledWA && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-800/50 dark:bg-emerald-950/30">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">Round {scheduledWA.round} scheduled</p>
              <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-400">
                {new Date(scheduledWA.date + "T12:00:00").toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })} at {timeLabel(scheduledWA.time)} · {scheduledWA.interviewerName}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button onClick={sendInterviewWA}
                className="flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1ebe5d] transition">
                <WAIcon className="h-3.5 w-3.5" /> Send WA invite
              </button>
              <button onClick={() => setScheduledWA(null)} className="rounded-lg p-1 text-emerald-500 hover:bg-emerald-100 dark:hover:bg-emerald-900/40">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
      {/* WA banner after reschedule */}
      {rescheduleWA && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-800/50 dark:bg-blue-950/30">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <p className="text-sm font-semibold text-blue-800 dark:text-blue-300">Round {rescheduleWA.round} rescheduled</p>
              <p className="mt-0.5 text-xs text-blue-700 dark:text-blue-400">
                New date: {new Date(rescheduleWA.date + "T12:00:00").toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })} at {timeLabel(rescheduleWA.time)}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button onClick={sendRescheduleWA}
                className="flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1ebe5d] transition">
                <WAIcon className="h-3.5 w-3.5" /> Notify candidate
              </button>
              <button onClick={() => setRescheduleWA(null)} className="rounded-lg p-1 text-blue-500 hover:bg-blue-100">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
      {/* WA banner after cancel */}
      {cancelWA && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-800/50 dark:bg-rose-950/30">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <p className="text-sm font-semibold text-rose-800 dark:text-rose-300">Round {cancelWA.round} interview cancelled</p>
              <p className="mt-0.5 text-xs text-rose-700 dark:text-rose-400">Notify the candidate via WhatsApp</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button onClick={sendCancelWA}
                className="flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1ebe5d] transition">
                <WAIcon className="h-3.5 w-3.5" /> Notify candidate
              </button>
              <button onClick={() => setCancelWA(null)} className="rounded-lg p-1 text-rose-500 hover:bg-rose-100">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
      {app.interviews.map((iv) => (
        <div key={iv.id} className="rounded-xl bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-slate-900">Interview Round {iv.round}</h4>
                {iv.cancelled && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">CANCELLED</span>}
                {!iv.cancelled && iv.result === "Passed" && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">PASSED</span>}
                {!iv.cancelled && iv.result === "Failed" && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">FAILED</span>}
                {!iv.cancelled && iv.result === "Not Attended" && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-700">NOT ATTENDED</span>}
                {!iv.cancelled && (!iv.result || iv.result === "Pending") && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">PENDING</span>}
                {iv.rescheduledFrom && <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-600">RESCHEDULED</span>}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                <Calendar className="mr-1 inline h-3 w-3" />{friendlyDate(iv.date)} at {timeLabel(iv.time)}
                <span className="mx-2">·</span>
                <User className="mr-1 inline h-3 w-3" />{iv.interviewerName}
              </p>
              {iv.rescheduledFrom && (
                <p className="mt-0.5 text-xs text-blue-500">Was: {iv.rescheduledFrom.date} {iv.rescheduledFrom.time}</p>
              )}
              {iv.completedAt && (iv.rating || iv.recommendation) && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {iv.rating ? (
                    <span className="flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                      {"★".repeat(iv.rating)}{"☆".repeat(5 - iv.rating)} {iv.rating}/5
                    </span>
                  ) : null}
                  {iv.recommendation && (
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      iv.recommendation === "Hire" ? "bg-emerald-100 text-emerald-700" :
                      iv.recommendation === "Hold" ? "bg-amber-100 text-amber-700" :
                      "bg-rose-100 text-rose-700"
                    }`}>{iv.recommendation}</span>
                  )}
                </div>
              )}
              {iv.feedback && (
                <div className="mt-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                  <p className="font-semibold text-slate-500 mb-1">Feedback:</p>
                  {iv.feedback}
                </div>
              )}
            </div>

            {!iv.cancelled && (!iv.result || iv.result === "Pending") && feedbackFor !== iv.id && rescheduleFor !== iv.id && cancelFor !== iv.id && (
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                <button onClick={() => setFeedbackFor(iv.id)} className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800">
                  Complete
                </button>
                <button onClick={() => { setRescheduleFor(iv.id); setRsDate(todayISO()); setRsTime(iv.time); }} className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition">
                  Reschedule
                </button>
                <button
                  onClick={() => { recordNotAttended(app.id, iv.id, identity.employeeName); logAuditEvent({ category: "recruitment", action: "interview_not_attended", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: `Interview Round ${iv.round} — candidate did not attend`, details: app.jobTitle }); }}
                  className="rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100 transition"
                >
                  Not Attended
                </button>
                <button onClick={() => setCancelFor(iv.id)} className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition">
                  Cancel
                </button>
              </div>
            )}
          </div>

          {/* Feedback form */}
          {feedbackFor === iv.id && (
            <div className="mt-3 border-t border-slate-100 pt-3 space-y-3">
              {/* Star rating */}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-600">Rating</p>
                <div className="flex gap-1">
                  {[1,2,3,4,5].map(s => (
                    <button key={s} type="button" onClick={() => setRating(s === rating ? 0 : s)}
                      className={`text-xl leading-none transition ${s <= rating ? "text-amber-400" : "text-slate-200 hover:text-amber-300"}`}>
                      ★
                    </button>
                  ))}
                  {rating > 0 && <span className="ml-1 self-center text-xs text-slate-500">{rating}/5</span>}
                </div>
              </div>
              {/* Recommendation */}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-600">Recommendation</p>
                <div className="flex gap-2">
                  {(["Hire", "Hold", "No Hire"] as const).map(rec => (
                    <button key={rec} type="button" onClick={() => setRecommendation(rec)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${recommendation === rec
                        ? rec === "Hire" ? "bg-emerald-500 text-white" : rec === "Hold" ? "bg-amber-500 text-white" : "bg-rose-500 text-white"
                        : "border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
                      {rec}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                className="w-full min-h-[80px] resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700"
                value={feedback}
                onChange={e => setFeedback(e.target.value)}
                placeholder="Interview notes..."
              />
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name={`result-${iv.id}`} checked={result === "Passed"} onChange={() => setResult("Passed")} className="text-emerald-600" />
                  <span className="text-sm font-medium text-emerald-700">Passed</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="radio" name={`result-${iv.id}`} checked={result === "Failed"} onChange={() => setResult("Failed")} className="text-rose-600" />
                  <span className="text-sm font-medium text-rose-700">Failed</span>
                </label>
                <div className="flex-1" />
                <button onClick={() => { setFeedbackFor(null); setRating(0); setRecommendation("Hire"); }} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100">Cancel</button>
                <button onClick={() => handleComplete(iv.id)} disabled={!feedback.trim()} className="rounded-lg bg-brand-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-50">
                  Submit
                </button>
              </div>
            </div>
          )}
          {/* Reschedule inline form */}
          {rescheduleFor === iv.id && (
            <div className="mt-3 border-t border-slate-100 pt-3 space-y-3">
              <p className="text-xs font-bold text-blue-700 uppercase tracking-wide">Reschedule Round {iv.round}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">New Date *</label>
                  <input type="date" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700" value={rsDate} onChange={e => setRsDate(e.target.value)} min={todayISO()} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">New Time *</label>
                  <input type="time" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700" value={rsTime} onChange={e => setRsTime(e.target.value)} />
                </div>
              </div>
              <div className="flex items-center gap-2 justify-end">
                <button onClick={() => setRescheduleFor(null)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100">Cancel</button>
                <button onClick={() => handleReschedule(iv)} disabled={!rsDate || !rsTime} className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  Reschedule
                </button>
              </div>
            </div>
          )}
          {/* Cancel confirmation */}
          {cancelFor === iv.id && (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="text-sm font-semibold text-rose-700 mb-3">Cancel Round {iv.round} interview?</p>
              <p className="text-xs text-slate-500 mb-3">The application will return to &quot;Under Review&quot; status. You can then reschedule or proceed differently.</p>
              <div className="flex items-center gap-2 justify-end">
                <button onClick={() => setCancelFor(null)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100">Keep interview</button>
                <button onClick={() => handleCancel(iv)} className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700">
                  Confirm cancel
                </button>
              </div>
            </div>
          )}
        </div>
      ))}

      {/* Schedule next interview after a Passed result */}
      {canAddNext && showNextIv !== lastIv.id && (
        <button
          onClick={() => { setShowNextIv(lastIv.id); setNextDate(todayISO()); setNextTime("10:00"); setNextInterviewerId(""); }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-brand-200 bg-brand-50 py-3 text-xs font-semibold text-brand-700 hover:border-brand-400 hover:bg-brand-100 transition"
        >
          <Calendar className="h-4 w-4" /> Schedule Next Interview (Round {lastIv.round + 1})
        </button>
      )}

      {canAddNext && showNextIv === lastIv.id && (
        <div className="rounded-xl bg-brand-50 p-4 space-y-3">
          <p className="text-xs font-bold text-brand-800 uppercase tracking-wide">Schedule Interview — Round {lastIv.round + 1}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Date *</label>
              <input type="date" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700" value={nextDate} onChange={e => setNextDate(e.target.value)} min={todayISO()} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Time *</label>
              <input type="time" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700" value={nextTime} onChange={e => setNextTime(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Interviewer *</label>
            <select className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700" value={nextInterviewerId} onChange={e => setNextInterviewerId(e.target.value)}>
              <option value="">Select interviewer...</option>
              {interviewers.map(e => <option key={e.id} value={e.id}>{e.name} ({e.role})</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2 justify-end">
            <button onClick={() => setShowNextIv(null)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-white">Cancel</button>
            <button onClick={() => handleScheduleNext(lastIv.round)} disabled={!nextInterviewerId || !nextDate || !nextTime} className="rounded-lg bg-brand-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
              Schedule
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
