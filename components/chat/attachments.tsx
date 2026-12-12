"use client";

import { useCallback, useRef, useState } from "react";
import { FileText, Mic, Pause, Play } from "lucide-react";
import type { ChatAttachment } from "@/lib/chat-store";

export const MAX_ATTACH_BYTES = 2 * 1024 * 1024; // 2 MB

export function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function fmtDur(s: number) { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }

export function VoicePlayer({ src, light }: { src: string; light?: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);

  const toggle = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) { a.pause(); } else { a.play(); }
    setPlaying(!playing);
  }, [playing]);

  const pct = duration > 0 ? (current / duration) * 100 : 0;

  return (
    <div className={`mt-1 flex items-center gap-2 rounded-2xl px-3 py-2 ${light ? "bg-white/15" : "bg-slate-200/60 dark:bg-slate-700"}`}>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={e => setDuration(Math.round((e.target as HTMLAudioElement).duration))}
        onTimeUpdate={e => setCurrent(Math.round((e.target as HTMLAudioElement).currentTime))}
        onEnded={() => { setPlaying(false); setCurrent(0); if (audioRef.current) audioRef.current.currentTime = 0; }}
      />
      <button
        onClick={toggle}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
          light ? "bg-white/20 hover:bg-white/30 text-white" : "bg-brand-700 hover:bg-brand-800 text-white"
        }`}
      >
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 translate-x-0.5" />}
      </button>
      <div className="flex flex-1 flex-col gap-1 min-w-0">
        <div
          className={`h-1.5 w-full rounded-full overflow-hidden ${light ? "bg-white/20" : "bg-slate-300 dark:bg-slate-600"}`}
          onClick={e => {
            const a = audioRef.current;
            if (!a || !duration) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            a.currentTime = ratio * duration;
          }}
          style={{ cursor: "pointer" }}
        >
          <div className={`h-full rounded-full transition-all ${light ? "bg-white/80" : "bg-brand-700 dark:bg-brand-300"}`} style={{ width: `${pct}%` }} />
        </div>
        <span className={`text-[10px] tabular-nums ${light ? "text-white/60" : "text-slate-400"}`}>
          {playing || current > 0 ? fmtDur(current) : fmtDur(duration)}
        </span>
      </div>
      <Mic className={`h-3.5 w-3.5 shrink-0 ${light ? "text-white/60" : "text-slate-400 dark:text-slate-500"}`} />
    </div>
  );
}

export function AttachmentBubble({ att, light }: { att: ChatAttachment; light?: boolean }) {
  if (att.type.startsWith("audio/")) {
    return <VoicePlayer src={att.data} light={light} />;
  }
  if (att.type.startsWith("image/")) {
    return (
      <a href={att.data} download={att.name} target="_blank" rel="noreferrer" className="mt-1 block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={att.data} alt={att.name} className="max-w-[220px] rounded-xl object-cover" />
      </a>
    );
  }
  return (
    <a href={att.data} download={att.name}
      className={`mt-1 flex items-center gap-2 rounded-xl px-3 py-2 transition ${light ? "bg-white/15 hover:bg-white/25" : "bg-slate-200/70 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600"}`}>
      <FileText className={`h-5 w-5 shrink-0 ${light ? "text-white" : "text-brand-700 dark:text-brand-300"}`} />
      <div className="min-w-0">
        <p className={`truncate text-xs font-semibold ${light ? "text-white" : "text-slate-800 dark:text-slate-100"}`}>{att.name}</p>
        <p className={`text-[10px] ${light ? "text-white/60" : "text-slate-400"}`}>{fmtBytes(att.size)}</p>
      </div>
    </a>
  );
}
