"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Mic, Paperclip, SendHorizontal, SmilePlus, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ChatAttachment } from "@/lib/chat-store";
import { attachmentError, canSend, composerShouldSend, fmtBytes } from "@/lib/chat-view";
import { cn } from "@/lib/utils";
import { fmtDur } from "./attachments";

const EMOJI = ["😀","😂","😊","🥰","😎","🤔","😅","😭","🤗","🤩","🫡","😮","🥳","👍","👎","👋","🙌","👏","💪","🤝","❤️","🔥","✅","⚠️","🎯","💡","📎","📊","🚀","🎉","💬","⏰","🔔","💰"];

const iconBtn = "h-10 w-10 shrink-0 text-secondary hover:text-primary";

/**
 * Message input with attachments, emoji and voice notes. Enter sends, Shift+Enter adds a line;
 * 16 px text on phones so iOS does not zoom. The draft survives switching conversations, and stays
 * (with its attachment) when the browser could not save the message (Phase 7 A5).
 */
export function Composer({ placeholder, recipient, onSend, hideHint = false }: {
  placeholder: string;
  /** Who the message goes to, for the screen-reader label. */
  recipient: string;
  /** True when stored; false keeps the draft so nothing typed is lost. */
  onSend: (text: string, attachment?: ChatAttachment) => boolean;
  /** No "Enter to send" line (the narrow top-bar panel). */
  hideHint?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<ChatAttachment | null>(null);
  const [error, setError] = useState("");
  const [showEmoji, setShowEmoji] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const durRef = useRef(0);

  // Grow with the text up to six lines; shrink back after a send.
  useEffect(() => {
    const t = inputRef.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${Math.min(t.scrollHeight, 160)}px`;
  }, [draft]);

  useEffect(() => () => { if (timerRef.current) window.clearInterval(timerRef.current); }, []);

  const ready = canSend(draft, !!pending);

  function send() {
    if (!ready) return;
    if (!onSend(draft, pending ?? undefined)) { inputRef.current?.focus(); return; }
    setDraft("");
    setPending(null);
    setError("");
    setShowEmoji(false);
    inputRef.current?.focus();
  }

  function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const tooBig = attachmentError(file.size);
    if (tooBig) { setError(tooBig); return; }
    setError("");
    const reader = new FileReader();
    reader.onload = () => setPending({ name: file.name, type: file.type, size: file.size, data: reader.result as string });
    reader.onerror = () => setError("The file could not be read. Try again.");
    reader.readAsDataURL(file);
  }

  async function startRecording() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || "audio/webm" });
        const tooBig = attachmentError(blob.size);
        if (tooBig) { setError(`The voice note is too long. ${tooBig}`); return; }
        const reader = new FileReader();
        reader.onload = () => setPending({ name: `Voice note (${fmtDur(durRef.current)})`, type: blob.type, size: blob.size, data: reader.result as string });
        reader.readAsDataURL(blob);
      };
      mr.start();
      mediaRef.current = mr;
      durRef.current = 0;
      setRecSeconds(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => { durRef.current += 1; setRecSeconds(s => s + 1); }, 1000);
    } catch {
      setError("The microphone is blocked or not available. Allow it in the browser to record a voice note.");
    }
  }

  function stopRecording(keep: boolean) {
    const mr = mediaRef.current;
    if (!mr || !recording) return;
    if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null; }
    if (!keep) { mr.ondataavailable = null; mr.onstop = null; mr.stream.getTracks().forEach(t => t.stop()); chunksRef.current = []; }
    mr.stop();
    setRecording(false);
    if (!keep) setRecSeconds(0);
  }

  return (
    <div className="border-t border-border bg-surface-card">
      {pending && !recording && (
        <div className="flex items-center gap-3 border-b border-border px-3 py-2">
          {pending.type.startsWith("image/")
            // eslint-disable-next-line @next/next/no-img-element -- data URL preview
            ? <img src={pending.data} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
            : pending.type.startsWith("audio/")
              ? <Mic aria-hidden className="h-5 w-5 shrink-0 text-brand-700 dark:text-brand-300" />
              : <FileText aria-hidden className="h-5 w-5 shrink-0 text-brand-700 dark:text-brand-300" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-primary"><bdi>{pending.name}</bdi></p>
            <p className="text-xs text-secondary">{fmtBytes(pending.size)} · sent with your next message</p>
          </div>
          <Button variant="ghost" size="icon" className={iconBtn} aria-label={`Remove ${pending.name}`} onClick={() => setPending(null)}>
            <X aria-hidden className="h-4 w-4" />
          </Button>
        </div>
      )}
      {error && <p role="alert" className="px-3 pt-2 text-sm text-danger-700 dark:text-rose-300">{error}</p>}
      {showEmoji && !recording && (
        <div role="group" aria-label="Emoji" className="flex max-h-28 flex-wrap gap-0.5 overflow-y-auto border-b border-border px-2 py-2">
          {EMOJI.map(em => (
            <button key={em} type="button" aria-label={`Insert ${em}`}
              onClick={() => { setDraft(d => d + em); inputRef.current?.focus(); }}
              className="rounded-md p-1.5 text-lg leading-none hover:bg-brand-25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:hover:bg-slate-800">{em}</button>
          ))}
        </div>
      )}
      <div className="flex items-end gap-1 px-2 py-2">
        <input ref={fileRef} type="file" className="sr-only" tabIndex={-1} aria-hidden onChange={pickFile} />
        {!recording && (
          <>
            <Button variant="ghost" size="icon" className={cn(iconBtn, showEmoji && "bg-brand-50 text-brand-700 dark:bg-brand-900 dark:text-brand-200")}
              aria-label="Emoji" aria-pressed={showEmoji} onClick={() => setShowEmoji(v => !v)}>
              <SmilePlus aria-hidden className="h-5 w-5" />
            </Button>
            <Button variant="ghost" size="icon" className={iconBtn} aria-label="Attach a file (up to 2 MB)" onClick={() => fileRef.current?.click()}>
              <Paperclip aria-hidden className="h-5 w-5" />
            </Button>
          </>
        )}
        {recording ? (
          <div role="status" className="flex min-h-10 flex-1 items-center gap-2 rounded-md border border-rose-200 bg-danger-50 px-3 text-sm font-medium text-danger-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-danger-500 motion-reduce:animate-none" />
            Recording <span aria-hidden className="tabular-nums">{fmtDur(recSeconds)}</span>
          </div>
        ) : (
          <textarea ref={inputRef} value={draft} rows={1} placeholder={placeholder}
            aria-label={`Message to ${recipient}. Enter sends, Shift+Enter adds a line.`}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => { if (composerShouldSend({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing })) { e.preventDefault(); send(); } }}
            className="max-h-40 min-h-10 flex-1 resize-none rounded-md border border-border bg-surface-page px-3 py-2 text-base text-primary placeholder:text-muted focus-visible:border-focus focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 sm:text-sm" />
        )}
        {recording ? (
          <>
            <Button variant="ghost" className="h-10" onClick={() => stopRecording(false)}>Discard</Button>
            <Button className="h-10" onClick={() => stopRecording(true)}><Square aria-hidden className="h-4 w-4" /> Stop</Button>
          </>
        ) : (
          <>
            <Button variant="ghost" size="icon" className={iconBtn} aria-label="Record a voice note" onClick={startRecording}>
              <Mic aria-hidden className="h-5 w-5" />
            </Button>
            <Button size="icon" className="h-10 w-10 shrink-0" aria-label="Send" disabled={!ready} onClick={send}>
              <SendHorizontal aria-hidden className="h-5 w-5" />
            </Button>
          </>
        )}
      </div>
      {!recording && !hideHint && <p aria-hidden className="hidden px-3 pb-2 text-xs text-muted sm:block">Enter to send · Shift+Enter for a new line</p>}
    </div>
  );
}
