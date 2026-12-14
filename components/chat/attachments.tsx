"use client";

import { useRef, useState } from "react";
import { FileText, Mic, Pause, Play } from "lucide-react";
import type { ChatAttachment } from "@/lib/chat-store";
import { fmtBytes } from "@/lib/chat-view";
import { cn } from "@/lib/utils";

export function fmtDur(s: number) { return `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`; }

/** Voice note: play / pause and a seek slider (a native range input, so it works from the keyboard). */
export function VoicePlayer({ src, mine }: { src: string; mine?: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);

  function toggle() {
    const a = audioRef.current;
    if (!a) return;
    if (playing) a.pause(); else void a.play();
    setPlaying(!playing);
  }

  return (
    <div className={cn("mt-1 flex min-w-[200px] items-center gap-2 rounded-lg px-2 py-1.5", mine ? "bg-brand-800" : "bg-surface-card")}>
      <audio ref={audioRef} src={src} preload="metadata"
        onLoadedMetadata={e => setDuration(Math.round(e.currentTarget.duration) || 0)}
        onTimeUpdate={e => setCurrent(Math.round(e.currentTarget.currentTime))}
        onEnded={() => { setPlaying(false); setCurrent(0); if (audioRef.current) audioRef.current.currentTime = 0; }} />
      <button type="button" onClick={toggle} aria-label={playing ? "Pause voice note" : "Play voice note"}
        className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2",
          mine ? "bg-white text-brand-800" : "bg-brand-700 text-white hover:bg-brand-800")}>
        {playing ? <Pause aria-hidden className="h-4 w-4" /> : <Play aria-hidden className="h-4 w-4 translate-x-px" />}
      </button>
      <input type="range" min={0} max={duration || 0} step={1} value={current} aria-label="Voice note position"
        aria-valuetext={`${fmtDur(current)} of ${fmtDur(duration)}`}
        onChange={e => { const a = audioRef.current; if (!a) return; a.currentTime = Number(e.target.value); setCurrent(Number(e.target.value)); }}
        className={cn("h-1.5 min-w-0 flex-1 cursor-pointer", mine ? "accent-white" : "accent-brand-700")} />
      <span className={cn("w-9 shrink-0 text-right text-xs tabular-nums", mine ? "text-white" : "text-secondary")}>
        {playing || current > 0 ? fmtDur(current) : fmtDur(duration)}
      </span>
      <Mic aria-hidden className={cn("h-3.5 w-3.5 shrink-0", mine ? "text-white" : "text-muted")} />
    </div>
  );
}

/** What a message carries: a voice note, an image (opens full size) or a file to download. */
export function AttachmentBubble({ att, mine, onOpenImage }: { att: ChatAttachment; mine?: boolean; onOpenImage: (att: ChatAttachment) => void }) {
  if (att.type.startsWith("audio/")) return <VoicePlayer src={att.data} mine={mine} />;
  if (att.type.startsWith("image/")) {
    return (
      <button type="button" onClick={() => onOpenImage(att)} aria-label={`Open image ${att.name}`}
        className="mt-1 block overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- data URL from the browser store */}
        <img src={att.data} alt="" className="max-h-60 max-w-[240px] object-cover" />
      </button>
    );
  }
  return (
    <a href={att.data} download={att.name}
      className={cn("mt-1 flex items-center gap-2 rounded-lg px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2",
        mine ? "bg-brand-800 hover:bg-brand-900" : "bg-surface-card hover:bg-brand-25 dark:hover:bg-slate-800")}>
      <FileText aria-hidden className={cn("h-5 w-5 shrink-0", mine ? "text-white" : "text-brand-700 dark:text-brand-300")} />
      <span className="min-w-0">
        <span className={cn("block truncate text-sm font-medium", mine ? "text-white" : "text-primary")}><bdi>{att.name}</bdi></span>
        <span className={cn("block text-xs", mine ? "text-white" : "text-secondary")}>{fmtBytes(att.size)} · Download</span>
      </span>
    </a>
  );
}
