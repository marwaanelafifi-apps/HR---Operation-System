"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

// ─── Custom time picker ───────────────────────────────────────────────────────
export function TimePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [raw, setRaw] = useState({ h: "10", m: "00", pm: false });

  // Sync raw state from external value prop on mount / prop change
  useEffect(() => {
    const [hStr, mStr] = value.split(":");
    const h24 = parseInt(hStr, 10) || 0;
    const m = parseInt(mStr, 10) || 0;
    const pm = h24 >= 12;
    const h12 = h24 === 0 ? 12 : h24 > 12 ? h24 - 12 : h24;
    setRaw({ h: String(h12), m: String(m).padStart(2, "0"), pm });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emit = (h: string, m: string, pm: boolean) => {
    const h12 = Math.min(12, Math.max(1, parseInt(h, 10) || 1));
    const min = Math.min(59, Math.max(0, parseInt(m, 10) || 0));
    const h24 = h12 === 12 ? (pm ? 12 : 0) : (pm ? h12 + 12 : h12);
    onChange(`${String(h24).padStart(2, "0")}:${String(min).padStart(2, "0")}`);
  };

  return (
    <div className="flex items-center gap-1.5 rounded-xl border border-brand-100 px-3 py-2.5 focus-within:border-brand-700 focus-within:ring-1 focus-within:ring-brand-700/20 dark:border-slate-700">
      <input
        type="text" inputMode="numeric" maxLength={2}
        value={raw.h}
        onFocus={e => e.target.select()}
        onChange={e => { const v = e.target.value.replace(/\D/g, ""); setRaw(r => ({ ...r, h: v })); emit(v, raw.m, raw.pm); }}
        className="w-7 bg-transparent text-center text-sm font-semibold text-slate-900 outline-none dark:text-white"
        placeholder="10"
      />
      <span className="text-sm font-semibold text-slate-400">:</span>
      <input
        type="text" inputMode="numeric" maxLength={2}
        value={raw.m}
        onFocus={e => e.target.select()}
        onChange={e => {
          const v = e.target.value.replace(/\D/g, "").slice(0, 2);
          setRaw(r => ({ ...r, m: v }));
          if (v.length === 2) emit(raw.h, v, raw.pm);
        }}
        onBlur={() => {
          const padded = raw.m.padStart(2, "0");
          setRaw(r => ({ ...r, m: padded }));
          emit(raw.h, padded, raw.pm);
        }}
        className="w-7 bg-transparent text-center text-sm font-semibold text-slate-900 outline-none dark:text-white"
        placeholder="00"
      />
      <div className="ml-1 flex overflow-hidden rounded-lg border border-brand-100 dark:border-slate-700">
        <button type="button" onClick={() => { setRaw(r => ({ ...r, pm: false })); emit(raw.h, raw.m, false); }}
          className={`px-2 py-0.5 text-xs font-semibold transition ${!raw.pm ? "bg-brand-700 text-white" : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"}`}>AM</button>
        <button type="button" onClick={() => { setRaw(r => ({ ...r, pm: true })); emit(raw.h, raw.m, true); }}
          className={`px-2 py-0.5 text-xs font-semibold transition ${raw.pm ? "bg-brand-700 text-white" : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"}`}>PM</button>
      </div>
    </div>
  );
}

// ─── Custom zone / generic select ────────────────────────────────────────────
export function CustomSelect({ value, onChange, placeholder, options }: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  options: string[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition focus:outline-none ${open ? "border-brand-700 ring-1 ring-brand-700/20" : "border-brand-100 dark:border-slate-700"} ${value ? "text-slate-900 dark:text-white" : "text-slate-400"} bg-transparent`}
      >
        <span>{value || placeholder}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-full overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <div className="max-h-56 overflow-y-auto py-1">
            {options.map(opt => (
              <button
                key={opt}
                type="button"
                onClick={() => { onChange(opt); setOpen(false); }}
                className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition hover:bg-brand-50 dark:hover:bg-slate-800 ${opt === value ? "bg-brand-50 font-semibold text-brand-700 dark:bg-slate-800 dark:text-brand-300" : "text-slate-700 dark:text-slate-200"}`}
              >
                {opt === value && <Check className="h-3.5 w-3.5 shrink-0 text-brand-700 dark:text-brand-300" />}
                {opt !== value && <span className="h-3.5 w-3.5 shrink-0" />}
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
