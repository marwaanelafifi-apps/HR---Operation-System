"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, MoreHorizontal, Trash2, User, X } from "lucide-react";
import { CARD, FOCUS, BTN, BTN_VARIANTS, useEscape } from "./shared";
import type { MenuItem, PreviewItem } from "./shared";

export function OverflowMenu({ items, placement }: { items: MenuItem[]; placement: "up" | "down" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useEscape(open, close);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        className={`${BTN} ${BTN_VARIANTS.secondary} px-2.5`}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open && (
        <div role="menu" className={`absolute right-0 z-50 min-w-[200px] overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-brand-950 ${placement === "up" ? "bottom-full mb-2" : "top-full mt-2"}`}>
          {items.map(item => (
            <button
              key={item.key}
              role="menuitem"
              onClick={() => { setOpen(false); item.onClick(); }}
              className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium focus-visible:outline-none ${item.danger
                ? "text-rose-600 hover:bg-rose-50 focus-visible:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10"
                : "text-slate-700 hover:bg-slate-50 focus-visible:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"}`}
            >
              <item.icon className="h-4 w-4" /> {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel, onCancel, onConfirm }: {
  title: string; message: string; confirmLabel: string; onCancel: () => void; onConfirm: () => void;
}) {
  useEscape(true, onCancel);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={onCancel}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className={`${CARD} w-full max-w-md p-6`} onClick={e => e.stopPropagation()}>
        <div className="flex gap-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
            <Trash2 className="h-5 w-5" />
          </span>
          <div>
            <h3 id="confirm-title" className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
            <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{message}</p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button autoFocus onClick={onCancel} className={`${BTN} ${BTN_VARIANTS.secondary}`}>Cancel</button>
          <button onClick={onConfirm} className={`${BTN} bg-rose-600 text-white hover:bg-rose-700`}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

export function SectionCard({ icon: Icon, title, children }: { icon: typeof User; title: string; children: React.ReactNode }) {
  return (
    <section className={`${CARD} p-5 sm:p-6`}>
      <h3 className="mb-5 flex items-center gap-2.5 text-[15px] font-semibold text-slate-900 dark:text-white">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-800 dark:text-brand-300">
          <Icon className="h-4 w-4" />
        </span>
        {title}
      </h3>
      {children}
    </section>
  );
}

export function Fact({ label, value, full, href }: { label: string; value?: React.ReactNode; full?: boolean; href?: string }) {
  const empty = value === undefined || value === null || value === "";
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-sm text-slate-900 dark:text-slate-100">
        {empty ? <span className="text-slate-400 dark:text-slate-500">—</span>
          : href ? <a href={href} className="text-brand-700 hover:underline dark:text-brand-300">{value}</a>
          : value}
      </dd>
    </div>
  );
}

export function Lightbox({ preview, onClose }: { preview: PreviewItem; onClose: () => void }) {
  useEscape(true, onClose);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={preview.title} className={`${CARD} flex max-h-[92vh] w-full max-w-5xl flex-col`} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
          <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">{preview.title}</h3>
          <div className="flex shrink-0 items-center gap-2">
            <a href={preview.src} download={preview.filename} className={`${BTN} ${BTN_VARIANTS.primary}`}>
              <Download className="h-4 w-4" /> Download
            </a>
            <button onClick={onClose} aria-label="Close preview" className={`rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 ${FOCUS}`}>
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-3">
          {preview.src.startsWith("data:application/pdf") ? (
            <iframe src={preview.src} title={preview.title} className="h-[78vh] w-full rounded-lg" />
          ) : (
            <img src={preview.src} alt={preview.title} className="mx-auto max-h-[78vh] w-auto rounded-lg object-contain" />
          )}
        </div>
      </div>
    </div>
  );
}
