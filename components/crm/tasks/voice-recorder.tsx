"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Mic, MicOff } from "lucide-react";
import { Button } from "@/components/ui/button";

// ── Web Speech API types (not in all TypeScript DOM libs) ─────────────────────
export interface SpeechRecognitionResult { readonly isFinal: boolean; 0: { readonly transcript: string } }
export interface SpeechRecognitionResultList { readonly length: number; [index: number]: SpeechRecognitionResult; }
export interface SpeechRecognitionEvent extends Event { readonly resultIndex: number; readonly results: SpeechRecognitionResultList; }
export interface ISpeechRecognition extends EventTarget {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: SpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void;
}
declare global {
  interface Window {
    SpeechRecognition: { new(): ISpeechRecognition };
    webkitSpeechRecognition: { new(): ISpeechRecognition };
  }
}

type CustomVoiceStep = "record" | "review";

export function VoiceRecorderPanel({
  onTranscript,
  onCancel,
  canSave = true,
}: {
  onTranscript: (text: string, lang: "ar" | "en") => void;
  onCancel: () => void;
  canSave?: boolean;
}) {
  const [voiceLang, setVoiceLang] = useState<"ar" | "en">("ar");
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [voiceStep, setVoiceStep] = useState<CustomVoiceStep>("record");
  const [supported, setSupported] = useState(true);
  const recRef = useRef<ISpeechRecognition | null>(null);

  useEffect(() => {
    setSupported(!!(window.SpeechRecognition || window.webkitSpeechRecognition));
  }, []);

  function startRecording() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const rec: ISpeechRecognition = new SR();
    rec.lang = voiceLang === "ar" ? "ar-EG" : "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    let final = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t + " "; else interim = t;
      }
      setTranscript(final + interim);
    };
    rec.onerror = () => setIsRecording(false);
    rec.onend = () => setIsRecording(false);
    rec.start();
    recRef.current = rec;
    setIsRecording(true);
  }

  function stopRecording() {
    recRef.current?.stop();
    setIsRecording(false);
  }

  const isAr = voiceLang === "ar";

  if (!supported) {
    return (
      <div className="rounded-2xl border border-brand-100 bg-brand-25 p-6 text-center dark:border-slate-700 dark:bg-slate-800">
        <p className="text-sm text-slate-500">Voice recording requires Chrome or Edge.</p>
        <button onClick={onCancel} className="mt-3 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">← Use text instead</button>
      </div>
    );
  }

  if (voiceStep === "review") {
    return (
      <div className="space-y-4">
        <button onClick={() => setVoiceStep("record")} className="flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-brand-700 dark:hover:text-brand-300">← Re-record</button>
        <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <p className={`mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400 ${isAr ? "text-right" : ""}`}>
            {isAr ? "النص المسجل — يمكنك التعديل قبل الحفظ" : "Your transcript — edit before saving"}
          </p>
          <textarea
            rows={6}
            value={transcript}
            onChange={e => setTranscript(e.target.value)}
            dir={isAr ? "rtl" : "ltr"}
            className={`w-full resize-none rounded-xl border border-brand-100 bg-brand-25 px-3 py-2.5 text-sm leading-7 text-slate-800 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 ${isAr ? "text-right" : ""}`}
          />
          <button onClick={() => { setTranscript(""); setVoiceStep("record"); }} className="mt-2 text-xs text-slate-400 hover:text-rose-500">
            {isAr ? "إعادة التسجيل" : "Clear & re-record"}
          </button>
        </div>
        <div className="flex justify-end gap-3 border-t border-border pt-4">
          <Button variant="outline" onClick={onCancel}>← Text mode</Button>
          <Button onClick={() => { stopRecording(); onTranscript(transcript.trim(), voiceLang); }} disabled={!transcript.trim() || !canSave}>
            <Check className="h-4 w-4" /> {isAr ? "حفظ وإتمام" : "Save & Submit"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <button onClick={onCancel} className="flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-brand-700 dark:hover:text-brand-300">← Text mode</button>
      <div className="rounded-2xl border border-brand-100 bg-brand-25 p-5 dark:border-slate-700 dark:bg-slate-800">
        <div className="mb-4 flex items-center gap-4">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Language</span>
          {(["ar", "en"] as const).map(l => (
            <label key={l} className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300">
              <input type="radio" name="vcLang" value={l} checked={voiceLang === l} onChange={() => { if (!isRecording) setVoiceLang(l); }} className="accent-brand-700" />
              {l === "ar" ? "العربية" : "English"}
            </label>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={isRecording ? stopRecording : startRecording}
            className={`flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition ${isRecording ? "bg-rose-100 text-rose-700 hover:bg-rose-200 dark:bg-rose-950 dark:text-rose-300" : "bg-brand-700 text-white hover:bg-brand-800"}`}
          >
            {isRecording ? <><MicOff className="h-4 w-4" /> Stop</> : <><Mic className="h-4 w-4" /> Start Recording</>}
          </button>
          {isRecording && <span className="flex items-center gap-1.5 text-sm font-medium text-rose-600 dark:text-rose-400"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" /> Recording…</span>}
          {!isRecording && transcript && <button onClick={() => setTranscript("")} className="text-xs text-slate-400 hover:text-rose-500">Clear</button>}
        </div>
      </div>
      {transcript ? (
        <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Transcript</p>
          <p className={`text-sm leading-7 text-slate-800 dark:text-slate-100 ${isAr ? "text-right" : ""}`} dir={isAr ? "rtl" : "ltr"}>{transcript}</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-brand-100 bg-white p-6 text-center text-sm text-slate-400 dark:border-slate-700 dark:bg-slate-900">
          {isAr ? "النص سيظهر هنا أثناء الكلام" : "Transcript will appear here as you speak"}
        </div>
      )}
      <div className="flex justify-end gap-3 border-t border-border pt-4">
        <Button variant="outline" onClick={onCancel}>← Text mode</Button>
        <Button onClick={() => setVoiceStep("review")} disabled={!transcript.trim() || isRecording}>
          {isAr ? "مراجعة قبل الحفظ" : "Review & Save"} →
        </Button>
      </div>
    </div>
  );
}
