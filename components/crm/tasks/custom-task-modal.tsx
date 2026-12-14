"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, ExternalLink, Lock, Mic, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type CustomTask } from "@/lib/crm-task-config";
import { addCustomTaskCompletion, isAssessmentBlocked, markAssessmentBlocked } from "@/lib/crm-store";
import { useIdentity } from "@/components/identity-context";
import { VoiceRecorderPanel } from "./voice-recorder";
import { inputCls, labelCls } from "./task-form-styles";

type CustomTaskMode = "text" | "voice";

// ── Task resources panel ──────────────────────────────────────────────────────
export function TaskResources({ task, onItemOpened }: { task: CustomTask; onItemOpened?: (id: string) => void }) {
  const links = task.links ?? [];
  const attachments = task.attachments ?? [];
  const [opened, setOpened] = useState<Set<string>>(new Set());

  if (links.length === 0 && attachments.length === 0) return null;

  function markOpened(id: string) {
    setOpened(prev => { const s = new Set(prev); s.add(id); return s; });
    onItemOpened?.(id);
  }

  const total = links.length + attachments.length;
  const allOpened = opened.size >= total;

  return (
    <div className="rounded-2xl border border-brand-100 bg-brand-25 p-4 dark:border-slate-700 dark:bg-slate-800">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Reference material</p>
        {!allOpened && (
          <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">Open all to continue ({opened.size}/{total})</span>
        )}
        {allOpened && (
          <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <Check className="h-3 w-3" /> All opened
          </span>
        )}
      </div>
      <div className="space-y-2">
        {links.map(lnk => {
          const done = opened.has(lnk.id);
          return (
            <a key={lnk.id} href={lnk.url} target="_blank" rel="noopener noreferrer" onClick={() => markOpened(lnk.id)}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition ${done ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300" : "border-brand-100 bg-white text-brand-700 hover:border-brand-700 hover:bg-brand-50 dark:border-slate-700 dark:bg-slate-900 dark:text-brand-300 dark:hover:border-brand-600 dark:hover:bg-brand-900"}`}
            >
              {done ? <Check className="h-4 w-4 shrink-0 text-emerald-500" /> : <ExternalLink className="h-4 w-4 shrink-0" />}
              <span className="flex-1 truncate font-medium">{lnk.label || lnk.url}</span>
            </a>
          );
        })}
        {attachments.map(att => {
          const done = opened.has(att.id);
          return (
            <a key={att.id} href={att.dataUrl} download={att.name} onClick={() => markOpened(att.id)}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition ${done ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40" : "border-brand-100 bg-white hover:border-brand-700 dark:border-slate-700 dark:bg-slate-900"}`}
            >
              {done ? <Check className="h-4 w-4 shrink-0 text-emerald-500" /> : <Paperclip className="h-4 w-4 shrink-0 text-slate-400" />}
              <span className="flex-1 truncate text-slate-700 dark:text-slate-200"><bdi>{att.name}</bdi></span>
              <span className="text-xs text-slate-400">
                {att.sizeBytes < 1024 ? `${att.sizeBytes} B` : att.sizeBytes < 1048576 ? `${(att.sizeBytes / 1024).toFixed(0)} KB` : `${(att.sizeBytes / 1048576).toFixed(1)} MB`}
              </span>
            </a>
          );
        })}
      </div>
    </div>
  );
}

// ── Normal acknowledgement modal ──────────────────────────────────────────────
export function CustomTaskAckModal({ task, date, onDone }: { task: CustomTask; date: string; onDone: () => void }) {
  const { employeeId: ME_ID } = useIdentity();
  const [mode, setMode] = useState<CustomTaskMode | null>(task.allowVoice ? null : "text");
  const [note, setNote] = useState("");
  const [openedCount, setOpenedCount] = useState(0);
  const startedAt = useRef(Date.now());

  const totalItems = (task.links?.length ?? 0) + (task.attachments?.length ?? 0);
  const allItemsOpened = totalItems === 0 || openedCount >= totalItems;
  const canSubmit = note.trim().length > 0 && allItemsOpened;

  function handleTextSubmit() {
    if (!canSubmit) return;
    addCustomTaskCompletion({ taskId: task.id, employeeId: ME_ID, date, note: note.trim(), wasBlocked: false, durationSeconds: Math.round((Date.now() - startedAt.current) / 1000) });
    onDone();
  }

  function handleVoiceSubmit(transcript: string) {
    addCustomTaskCompletion({ taskId: task.id, employeeId: ME_ID, date, note: transcript, wasBlocked: false, durationSeconds: Math.round((Date.now() - startedAt.current) / 1000) });
    onDone();
  }

  if (mode === null) {
    return (
      <div className="space-y-4">
        {task.description && <p className="text-sm text-slate-500 dark:text-slate-400"><bdi>{task.description}</bdi></p>}
        <TaskResources task={task} onItemOpened={() => setOpenedCount(c => c + 1)} />
        {!allItemsOpened && <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">Open all reference materials above before continuing.</p>}
        <p className="text-sm text-slate-500 dark:text-slate-400">How would you like to complete this task?</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <button onClick={() => setMode("text")} className="flex flex-col items-center gap-3 rounded-2xl border-2 border-brand-100 bg-white p-6 text-center transition hover:border-brand-700 hover:bg-brand-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-brand-600 dark:hover:bg-brand-900">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 dark:bg-brand-900">
              <svg className="h-6 w-6 text-brand-700 dark:text-brand-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            </span>
            <div><p className="font-semibold text-slate-900 dark:text-white">Type</p><p className="mt-1 text-xs text-slate-400">Write a completion note</p></div>
          </button>
          <button onClick={() => setMode("voice")} className="flex flex-col items-center gap-3 rounded-2xl border-2 border-brand-100 bg-white p-6 text-center transition hover:border-brand-700 hover:bg-brand-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-brand-600 dark:hover:bg-brand-900">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 dark:bg-brand-900"><Mic className="h-6 w-6 text-brand-700 dark:text-brand-300" /></span>
            <div><p className="font-semibold text-slate-900 dark:text-white">Voice Note</p><p className="mt-1 text-xs text-slate-400">Record in Arabic or English</p></div>
          </button>
        </div>
        <div className="flex justify-end pt-2"><Button variant="outline" onClick={onDone}>Cancel</Button></div>
      </div>
    );
  }

  if (mode === "voice") {
    return (
      <div className="space-y-4">
        {task.description && <p className="text-sm text-slate-500 dark:text-slate-400"><bdi>{task.description}</bdi></p>}
        <TaskResources task={task} onItemOpened={() => setOpenedCount(c => c + 1)} />
        {!allItemsOpened && <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">Open all reference materials above before submitting.</p>}
        <VoiceRecorderPanel onTranscript={handleVoiceSubmit} canSave={allItemsOpened} onCancel={() => setMode(null)} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {task.description && <p className="text-sm text-slate-500 dark:text-slate-400"><bdi>{task.description}</bdi></p>}
      <TaskResources task={task} onItemOpened={() => setOpenedCount(c => c + 1)} />
      {task.allowVoice && (
        <button onClick={() => setMode(null)} className="flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-brand-700 dark:hover:text-brand-300">← Change method</button>
      )}
      <div>
        <label className={labelCls}>Completion note *</label>
        <textarea rows={4} value={note} onChange={e => setNote(e.target.value)} placeholder="Describe what you did to complete this task…" className={`${inputCls} resize-none`} />
        <p className="mt-1 text-xs text-slate-400">A note is required to mark this task as complete.</p>
      </div>
      {!allItemsOpened && totalItems > 0 && (
        <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">Open all reference materials ({openedCount}/{totalItems}) before submitting.</p>
      )}
      <div className="flex justify-end gap-3 border-t border-border pt-4">
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button onClick={handleTextSubmit} disabled={!canSubmit}><Check className="h-4 w-4" /> Mark Complete</Button>
      </div>
    </div>
  );
}

// ── Integrity-locked assessment modal ─────────────────────────────────────────
export function PriorityAssessmentModal({ task, date, onDone }: { task: CustomTask; date: string; onDone: () => void }) {
  const { employeeId: ME_ID, employeeName: ME_NAME } = useIdentity();
  const [mode, setMode] = useState<CustomTaskMode | null>(task.allowVoice ? null : "text");
  const [note, setNote] = useState("");
  const [blocked, setBlocked] = useState(() => isAssessmentBlocked(ME_ID, task.id, date));
  const [openedCount, setOpenedCount] = useState(0);
  const startedAt = useRef(Date.now());
  const linkJustClicked = useRef(false);

  const totalItems = (task.links?.length ?? 0) + (task.attachments?.length ?? 0);
  const allItemsOpened = totalItems === 0 || openedCount >= totalItems;

  function onItemOpened() {
    setOpenedCount(c => c + 1);
    linkJustClicked.current = true;
    setTimeout(() => { linkJustClicked.current = false; }, 3000);
  }

  useEffect(() => {
    function handleVisibility() {
      if (document.hidden && !linkJustClicked.current) {
        markAssessmentBlocked(ME_ID, ME_NAME, task.id, task.labelEn, date);
        setBlocked(true);
      }
    }
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [task.id, date, ME_ID, ME_NAME]);

  useEffect(() => {
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "Complete this assessment before leaving — closing the tab will prevent submission.";
      return e.returnValue;
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const canSubmit = !blocked && note.trim().length > 0 && allItemsOpened;

  function handleSubmit() {
    if (!canSubmit) return;
    addCustomTaskCompletion({ taskId: task.id, employeeId: ME_ID, date, note: note.trim(), wasBlocked: false, durationSeconds: Math.round((Date.now() - startedAt.current) / 1000) });
    onDone();
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white dark:bg-slate-950" role="dialog" aria-modal="true">
      <div className="flex items-start gap-3 bg-amber-500 px-6 py-3 text-white dark:bg-amber-600">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="text-sm font-semibold">Do not open other apps or search engines — this will permanently lock your assessment.</p>
          <p className="mt-0.5 text-xs text-amber-100">Reference links and attachments provided in this task are allowed to open safely.</p>
        </div>
      </div>
      <div className="flex flex-1 flex-col overflow-y-auto">
        <div className="mx-auto w-full max-w-2xl px-6 py-10">
          <div className="mb-6 flex items-start gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-950">
              <Lock className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">Priority Assessment</p>
              <h1 className="mt-0.5 text-2xl font-semibold text-slate-900 dark:text-white">{task.labelEn}</h1>
              {task.labelAr && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400" dir="rtl">{task.labelAr}</p>}
            </div>
          </div>

          {task.description && (
            <div className="mb-4 rounded-2xl border border-brand-100 bg-brand-25 px-5 py-4 dark:border-slate-700 dark:bg-slate-900">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Instructions</p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400"><bdi>{task.description}</bdi></p>
            </div>
          )}

          <div className="mb-6">
            <TaskResources task={task} onItemOpened={onItemOpened} />
            {!allItemsOpened && totalItems > 0 && !blocked && (
              <p className="mt-2 text-xs font-semibold text-amber-600 dark:text-amber-400">Open all reference materials ({openedCount}/{totalItems}) before submitting.</p>
            )}
          </div>

          {blocked ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-8 text-center dark:border-rose-900 dark:bg-rose-950/40">
              <Lock className="mx-auto mb-3 h-8 w-8 text-rose-500" />
              <p className="text-lg font-semibold text-rose-700 dark:text-rose-300">Assessment Locked</p>
              <p className="mt-2 text-sm text-rose-600 dark:text-rose-400">You left this screen while the assessment was open. This session cannot be submitted.</p>
              <p className="mt-3 text-xs text-rose-500">Contact your manager to have this task reassigned.</p>
            </div>
          ) : mode === null ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-500 dark:text-slate-400">How would you like to complete this assessment?</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <button onClick={() => setMode("text")} className="flex flex-col items-center gap-3 rounded-2xl border-2 border-brand-100 bg-white p-6 text-center transition hover:border-brand-700 hover:bg-brand-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-brand-600 dark:hover:bg-brand-900">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 dark:bg-brand-900">
                    <svg className="h-6 w-6 text-brand-700 dark:text-brand-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                  </span>
                  <div><p className="font-semibold text-slate-900 dark:text-white">Type answer</p><p className="mt-1 text-xs text-slate-400">Write your response</p></div>
                </button>
                <button onClick={() => setMode("voice")} className="flex flex-col items-center gap-3 rounded-2xl border-2 border-brand-100 bg-white p-6 text-center transition hover:border-brand-700 hover:bg-brand-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-brand-600 dark:hover:bg-brand-900">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 dark:bg-brand-900"><Mic className="h-6 w-6 text-brand-700 dark:text-brand-300" /></span>
                  <div><p className="font-semibold text-slate-900 dark:text-white">Voice Note</p><p className="mt-1 text-xs text-slate-400">Record in Arabic or English</p></div>
                </button>
              </div>
            </div>
          ) : mode === "voice" ? (
            <VoiceRecorderPanel
              onTranscript={(text) => {
                addCustomTaskCompletion({ taskId: task.id, employeeId: ME_ID, date, note: text, wasBlocked: false, durationSeconds: Math.round((Date.now() - startedAt.current) / 1000) });
                onDone();
              }}
              canSave={allItemsOpened}
              onCancel={() => setMode(null)}
            />
          ) : (
            <div className="space-y-4">
              {task.allowVoice && (
                <button onClick={() => setMode(null)} className="flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-brand-700 dark:hover:text-brand-300">← Change method</button>
              )}
              <div>
                <label className={labelCls}>Your answer / completion note *</label>
                <textarea rows={6} value={note} onChange={e => setNote(e.target.value)}
                  placeholder="Write your response here — answer from memory, do not search or use AI…"
                  className={`${inputCls} resize-none`} autoFocus />
                <p className="mt-1.5 text-xs text-slate-400">Stay on this screen. Switching tabs or apps will permanently lock this assessment.</p>
              </div>
              <Button className="w-full py-3 text-base" onClick={handleSubmit} disabled={!canSubmit}>
                <Check className="h-5 w-5" /> Submit Assessment
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
