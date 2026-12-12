"use client";

import { useRef, useState } from "react";
import { Check, FileText, Mic, MicOff, Paperclip, SmilePlus, X } from "lucide-react";
import type { ChatAttachment } from "@/lib/chat-store";
import { MAX_ATTACH_BYTES, fmtBytes, fmtDur } from "./attachments";

/** Message input with attachments, emoji and voice notes. Enter sends, Shift+Enter adds a line. */
export function Composer({ placeholder, onSend }: { placeholder: string; onSend: (text: string, attachment?: ChatAttachment) => void }) {
  const [draft, setDraft] = useState("");
  const [pendingAttach, setPendingAttach] = useState<ChatAttachment | null>(null);
  const [attachErr, setAttachErr] = useState("");
  const [showEmoji, setShowEmoji] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const recDurRef = useRef(0); // tracks elapsed seconds for onstop closure
  const inputRef = useRef<HTMLTextAreaElement>(null);

  function handleSend() {
    if (!draft.trim() && !pendingAttach) return;
    onSend(draft, pendingAttach ?? undefined);
    setDraft("");
    setPendingAttach(null);
    setAttachErr("");
    inputRef.current?.focus();
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_ATTACH_BYTES) { setAttachErr(`File too large (max 2 MB). This file is ${fmtBytes(file.size)}.`); return; }
    setAttachErr("");
    const reader = new FileReader();
    reader.onload = () => setPendingAttach({ name: file.name, type: file.type, size: file.size, data: reader.result as string });
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mr.ondataavailable = e => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      mr.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mr.mimeType || "audio/webm" });
        const reader = new FileReader();
        reader.onload = () => {
          setPendingAttach({ name: `Voice note (${fmtDur(recDurRef.current)})`, type: blob.type, size: blob.size, data: reader.result as string });
        };
        reader.readAsDataURL(blob);
      };
      mr.start();
      mediaRecRef.current = mr;
      setRecording(true);
      setRecSeconds(0);
      recDurRef.current = 0;
      recTimerRef.current = window.setInterval(() => {
        recDurRef.current += 1;
        setRecSeconds(s => s + 1);
      }, 1000);
    } catch { setAttachErr("Microphone access denied."); }
  }

  function stopRecording() {
    if (!mediaRecRef.current || !recording) return;
    if (recTimerRef.current) { window.clearInterval(recTimerRef.current); recTimerRef.current = null; }
    mediaRecRef.current.stop();
    setRecording(false);
  }

  function cancelRecording() {
    if (!mediaRecRef.current || !recording) return;
    if (recTimerRef.current) { window.clearInterval(recTimerRef.current); recTimerRef.current = null; }
    mediaRecRef.current.ondataavailable = null;
    mediaRecRef.current.onstop = null;
    mediaRecRef.current.stop();
    audioChunksRef.current = [];
    recDurRef.current = 0;
    setRecording(false);
    setRecSeconds(0);
  }

  function handleKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  }

  return (
      <div className="border-t border-brand-100 dark:border-slate-700 bg-white dark:bg-slate-900">
        {/* Pending attachment chip */}
        {pendingAttach && !recording && (
          <div className="flex items-center gap-2 border-b border-brand-100 dark:border-slate-700 px-4 py-2">
            {pendingAttach.type.startsWith("audio/")
              ? <Mic className="h-4 w-4 shrink-0 text-brand-700 dark:text-brand-300" />
              : pendingAttach.type.startsWith("image/")
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={pendingAttach.data} alt={pendingAttach.name} className="h-9 w-9 rounded-lg object-cover shrink-0" />
                : <FileText className="h-4 w-4 shrink-0 text-brand-700 dark:text-brand-300" />
            }
            <div className="flex-1 min-w-0">
              <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">{pendingAttach.name}</p>
              <p className="text-[10px] text-slate-400">{fmtBytes(pendingAttach.size)}</p>
            </div>
            <button onClick={() => setPendingAttach(null)} className="rounded-lg p-1 text-slate-400 hover:text-rose-500 transition"><X className="h-4 w-4" /></button>
          </div>
        )}
        {attachErr && <p className="text-xs text-rose-500 px-4 pt-1.5">{attachErr}</p>}
        {/* Emoji picker */}
        {showEmoji && !recording && (
          <div className="border-b border-brand-100 dark:border-slate-700 px-3 py-2 flex flex-wrap gap-0.5 max-h-28 overflow-y-auto">
            {["😀","😂","😊","🥰","😎","🤔","😅","😭","🤗","🤩","🫡","😤","😮","🤣","😇","🥳","👍","👎","👋","🙌","👏","💪","🤝","❤️","🔥","✅","⚠️","🎯","💡","📎","🗂️","📊","✏️","🚀","🎉","💬","📧","⏰","🔔","💰"].map(em => (
              <button key={em} onClick={() => { setDraft(d => d + em); setShowEmoji(false); inputRef.current?.focus(); }}
                className="rounded p-1 text-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition leading-none">{em}</button>
            ))}
          </div>
        )}
        {/* Text input row — textarea + Send on same line */}
        <div className="flex items-end gap-2 px-3 py-2">
          {recording ? (
            <div className="flex flex-1 items-center gap-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 px-4 py-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
              <span className="flex-1 font-semibold text-rose-600 dark:text-rose-400">Recording… {fmtDur(recSeconds)}</span>
              <button onClick={cancelRecording} className="rounded-lg p-1 text-slate-400 hover:text-rose-500 transition" title="Cancel"><MicOff className="h-4 w-4" /></button>
            </div>
          ) : (
            <textarea
              ref={inputRef}
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={handleKey}
              placeholder={placeholder}
              rows={1}
              className="flex-1 resize-none bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white max-h-36 overflow-y-auto py-2"
              onInput={e => { const t = e.currentTarget; t.style.height = "auto"; t.style.height = `${Math.min(t.scrollHeight, 144)}px`; }}
            />
          )}
          {recording ? (
            <button onClick={stopRecording}
              className="shrink-0 flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 transition">
              <Check className="h-4 w-4" /> Done
            </button>
          ) : (
            <button onClick={handleSend} disabled={!draft.trim() && !pendingAttach}
              className="shrink-0 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 transition disabled:opacity-30">
              Send
            </button>
          )}
        </div>
        {/* Toolbar row */}
        <div className="flex items-center gap-1 border-t border-brand-100/60 dark:border-slate-700/60 px-3 py-1.5">
          <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChange} />
          <button onClick={() => setShowEmoji(v => !v)} title="Emoji"
            className={`rounded-lg p-1.5 transition ${showEmoji ? "bg-brand-700/10 text-brand-700 dark:text-brand-300" : "text-slate-400 hover:text-brand-700 dark:hover:text-brand-300 hover:bg-slate-100 dark:hover:bg-slate-800"}`}>
            <SmilePlus className="h-4 w-4" />
          </button>
          <button onClick={() => fileInputRef.current?.click()} title="Attach file"
            className="rounded-lg p-1.5 text-slate-400 hover:text-brand-700 dark:hover:text-brand-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
            <Paperclip className="h-4 w-4" />
          </button>
          <button onClick={recording ? stopRecording : startRecording} title={recording ? "Stop recording" : "Voice note"}
            className={`rounded-lg p-1.5 transition ${recording ? "text-rose-500 bg-rose-50 dark:bg-rose-900/20" : "text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800"}`}>
            <Mic className="h-4 w-4" />
          </button>
        </div>
      </div>
  );
}
