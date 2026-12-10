"use client";

import { useState } from "react";
import { Check, Clock, Copy, Lock, LockOpen, ShieldCheck, AlertTriangle, BookOpen } from "lucide-react";
import { WAIcon } from "@/components/ui/wa-icon";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { friendlyDate, timeLabel } from "@/lib/format";
import { completeExam, unlockExam, updateExamSettings, examLockEnabled, examAllowedExits, EXAM_VIOLATION_LABELS } from "@/lib/job-applications-store";
import type { JobApplication } from "@/lib/job-applications-store";
import { examInviteUrl } from "../shared";

// ── Exams tab ────────────────────────────────────────────────────────────────

export function ExamsTab({ app }: { app: JobApplication }) {
  const [scoreFor, setScoreFor] = useState<string | null>(null);
  const [score, setScore] = useState("");
  const [examNotes, setExamNotes] = useState("");
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [editSettingsFor, setEditSettingsFor] = useState<string | null>(null);

  function handleComplete(examId: string) {
    completeExam(app.id, examId, score, examNotes);
    setScoreFor(null);
    setScore("");
    setExamNotes("");
  }

  function copyExamLink(token: string) {
    const url = `${window.location.origin}/exam/${token}`;
    navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  }

  if (app.exams.length === 0) {
    return (
      <div className="rounded-xl bg-white py-16 text-center shadow-sm">
        <BookOpen className="mx-auto mb-3 h-10 w-10 text-slate-300" />
        <p className="text-sm font-semibold text-slate-500">No exams scheduled yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {app.exams.map(ex => (
        <div key={ex.id} className="rounded-xl bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-bold text-slate-900">{ex.title}</h4>
                {ex.completedAt ? (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">SCORED</span>
                ) : ex.lockedAt ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700"><Lock className="h-2.5 w-2.5" /> LOCKED</span>
                ) : ex.candidateSubmittedAt ? (
                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">SUBMITTED</span>
                ) : ex.candidateStartedAt ? (
                  <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-bold text-brand-700">IN PROGRESS</span>
                ) : (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">PENDING</span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                <Clock className="mr-1 inline h-3 w-3" />{friendlyDate(ex.scheduledAt.slice(0, 10))} at {timeLabel(ex.scheduledAt.slice(11, 16))}
              </p>
              {ex.instructions && (
                <p className="mt-1 text-xs text-slate-600">{ex.instructions}</p>
              )}

              {/* Exam Link */}
              {ex.token && (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-[11px] text-slate-400">Exam Link:</span>
                  <button onClick={() => copyExamLink(ex.token)} className="flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-brand-700 hover:bg-slate-200 transition">
                    {copiedToken === ex.token ? <><Check className="h-3 w-3" /> Copied!</> : <><Copy className="h-3 w-3" /> Copy Link</>}
                  </button>
                  {app.phone && !ex.candidateSubmittedAt && (
                    <button
                      onClick={() => window.open(examInviteUrl(app, ex), "_blank", "noopener,noreferrer")}
                      className="flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 transition"
                    >
                      <WAIcon className="h-3 w-3" /> Send on WhatsApp
                    </button>
                  )}
                </div>
              )}
              {ex.token && !ex.candidateSubmittedAt && <PrototypeLinkNote className="mt-1" />}

              {/* Candidate timeline */}
              {(ex.candidateVerifiedAt || ex.candidateStartedAt || ex.candidateSubmittedAt) && (
                <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-400">
                  {ex.candidateVerifiedAt && <span>Verified: {new Date(ex.candidateVerifiedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>}
                  {ex.candidateStartedAt && <span>Started: {new Date(ex.candidateStartedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>}
                  {ex.candidateSubmittedAt && <span className="text-emerald-600 font-medium">Submitted: {new Date(ex.candidateSubmittedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>}
                </div>
              )}

              {/* Proctoring */}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3 text-brand-700" />
                  {examLockEnabled(ex)
                    ? `Anti-cheating lock on · ${examAllowedExits(ex) === 0 ? "locks on first exit" : `${examAllowedExits(ex)} warning${examAllowedExits(ex) === 1 ? "" : "s"} before lock`}`
                    : "Anti-cheating lock off · exits are logged only"}
                </span>
                {!ex.completedAt && (
                  <button
                    onClick={() => setEditSettingsFor(editSettingsFor === ex.id ? null : ex.id)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-brand-700 hover:text-brand-700"
                  >
                    {editSettingsFor === ex.id ? "Close" : "Edit settings"}
                  </button>
                )}
              </div>
              {editSettingsFor === ex.id && (
                <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Anti-cheating settings</p>
                  <label className="mt-2 flex items-center gap-2 text-[12px] text-slate-700">
                    <input
                      type="checkbox"
                      checked={examLockEnabled(ex)}
                      onChange={e => updateExamSettings(app.id, ex.id, { lockEnabled: e.target.checked })}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-brand-700 focus:ring-brand-700"
                    />
                    <span>Lock the exam when the candidate leaves beyond the allowed warnings</span>
                  </label>
                  <div className="mt-2 flex items-center gap-2 text-[12px] text-slate-700">
                    <label htmlFor={`allowed-${ex.id}`} className="shrink-0">Warnings before locking</label>
                    <select
                      id={`allowed-${ex.id}`}
                      value={examAllowedExits(ex)}
                      onChange={e => updateExamSettings(app.id, ex.id, { allowedExits: Number(e.target.value) })}
                      disabled={!examLockEnabled(ex)}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[12px] focus:border-brand-700 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                    >
                      <option value={0}>0 — lock on first exit</option>
                      <option value={1}>1 warning</option>
                      <option value={2}>2 warnings</option>
                      <option value={3}>3 warnings</option>
                    </select>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">Changes take effect the next time the candidate opens the exam link.</p>
                </div>
              )}
              {(ex.violations?.length ?? 0) > 0 && (
                <div className={`mt-2 rounded-lg border p-3 ${ex.lockedAt ? "border-rose-200 bg-rose-50" : "border-amber-200 bg-amber-50"}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className={`flex items-center gap-1.5 text-xs font-semibold ${ex.lockedAt ? "text-rose-700" : "text-amber-800"}`}>
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {ex.lockedAt
                        ? `Locked ${new Date(ex.lockedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}, answers auto-submitted`
                        : `Candidate left the exam ${ex.violations!.length} time${ex.violations!.length === 1 ? "" : "s"}`}
                    </p>
                    {ex.lockedAt && !ex.completedAt && (
                      <button onClick={() => unlockExam(app.id, ex.id)}
                        className="flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                        title="Let the candidate reopen the link and continue. Their saved answers are kept.">
                        <LockOpen className="h-3 w-3" /> Unlock exam
                      </button>
                    )}
                  </div>
                  <ol className="mt-2 space-y-1">
                    {ex.violations!.map((v, vi) => (
                      <li key={vi} className="flex gap-2 text-[11px] text-slate-600">
                        <span className="w-28 shrink-0 tabular-nums text-slate-400">{new Date(v.at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
                        <span>{EXAM_VIOLATION_LABELS[v.type]}</span>
                      </li>
                    ))}
                  </ol>
                  {ex.unlockedAt && <p className="mt-2 text-[11px] text-slate-500">Unlocked by the hiring team on {new Date(ex.unlockedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}.</p>}
                </div>
              )}

              {/* Candidate answers */}
              {ex.candidateSubmittedAt && ex.questions && ex.questions.length > 0 && (
                <div className="mt-3 rounded-lg bg-slate-50 p-3 space-y-3">
                  <p className="text-xs font-semibold text-slate-600">Candidate Answers</p>
                  {ex.questions.map((q, qi) => (
                    <div key={qi} className="rounded-lg bg-white p-3 border border-slate-100">
                      <div className="flex items-baseline gap-1.5 mb-1">
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-700 text-[9px] font-bold text-white">{qi + 1}</span>
                        <p className="text-xs font-semibold text-slate-700">{q.question}</p>
                      </div>
                      <p className="ml-5.5 text-xs text-slate-600 whitespace-pre-wrap">{q.answer || <span className="italic text-slate-400">No answer provided</span>}</p>
                    </div>
                  ))}
                </div>
              )}

              {ex.score && (
                <div className="mt-2 rounded-lg bg-emerald-50 p-3 text-xs text-slate-700">
                  <p className="font-semibold text-emerald-700 mb-1">Score: {ex.score}</p>
                  {ex.notes && <p>{ex.notes}</p>}
                </div>
              )}
            </div>
            {!ex.completedAt && scoreFor !== ex.id && ex.candidateSubmittedAt && (
              <button onClick={() => setScoreFor(ex.id)} className="shrink-0 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800">
                Record Score
              </button>
            )}
          </div>

          {scoreFor === ex.id && (
            <div className="mt-3 border-t border-slate-100 pt-3 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Score</label>
                  <input className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={score} onChange={e => setScore(e.target.value)} placeholder="e.g. 85/100" />
                </div>
              </div>
              <textarea
                className="w-full min-h-[80px] resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700"
                value={examNotes}
                onChange={e => setExamNotes(e.target.value)}
                placeholder="Exam notes..."
              />
              <div className="flex items-center gap-2 justify-end">
                <button onClick={() => setScoreFor(null)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100">Cancel</button>
                <button onClick={() => handleComplete(ex.id)} disabled={!score.trim()} className="rounded-lg bg-brand-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-50">
                  Save
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
