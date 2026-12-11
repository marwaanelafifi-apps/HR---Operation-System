"use client";

/** National ID side preview (document list). */
export function InlineIdPreview({ label, src, name }: { label: string; src: string; name: string }) {
  function download() {
    const a = document.createElement("a");
    a.href = src;
    a.download = `${name.replace(/\s+/g, "_")}-national-id-${label.toLowerCase()}.jpg`;
    a.click();
  }
  return (
    <figure className="overflow-hidden rounded-xl border border-brand-100 bg-white dark:border-slate-700 dark:bg-slate-900">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`National ID ${label}`} className="h-28 w-full object-cover" />
      <figcaption className="flex items-center justify-between gap-2 border-t border-brand-100 bg-brand-25 px-2 py-1 dark:border-slate-700 dark:bg-slate-800">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</span>
        <div className="flex items-center gap-1">
          <a href={src} target="_blank" rel="noreferrer" className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950/30">View</a>
          <button onClick={download} className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Download</button>
        </div>
      </figcaption>
    </figure>
  );
}

