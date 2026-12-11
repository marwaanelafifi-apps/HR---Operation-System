"use client";

import { useState } from "react";
import { Download, Eye, EyeOff, FileText, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { friendlyDate } from "@/lib/format";
import { dataUrlSize, fileStem, localDayOf } from "@/lib/recruitment";
import type { JobApplication } from "@/lib/job-applications-store";
import { Lightbox, Panel, type PreviewItem } from "../ui";

/** National ID (blurred until revealed) and the CV, each with view and download. */
export function DocumentsPanel({ app }: { app: JobApplication }) {
  const [preview, setPreview] = useState<PreviewItem | null>(null);
  const stem = fileStem(app.fullName);
  const isPdf = !!app.cvData?.startsWith("data:application/pdf");

  return (
    <Panel title="Documents" description="ID images stay blurred until you reveal them." className="xl:col-span-2">
      <div className="space-y-5">
        <div>
          <h4 className="mb-2 text-sm font-medium text-secondary">National ID</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <IdImage src={app.idFrontData} side="Front" filename={`${stem}_ID_front`} onView={src => setPreview({ src, title: "National ID — front", filename: `${stem}_ID_front` })} />
            <IdImage src={app.idBackData} side="Back" filename={`${stem}_ID_back`} onView={src => setPreview({ src, title: "National ID — back", filename: `${stem}_ID_back` })} />
          </div>
        </div>

        <div>
          <h4 className="mb-2 text-sm font-medium text-secondary">CV</h4>
          {app.cvData ? (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-border p-3">
              <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-danger-50 text-danger-700 dark:bg-rose-950 dark:text-rose-300">
                <FileText className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1 basis-48">
                <p className="truncate text-sm font-semibold text-primary" title={app.cvFileName}>{app.cvFileName || "CV"}</p>
                <p className="text-xs text-muted">{dataUrlSize(app.cvData)} · uploaded {uploadedLabel(app.submittedAt)}</p>
              </div>
              <div className="flex gap-2">
                {isPdf && (
                  <Button variant="outline" size="sm" onClick={() => setPreview({ src: app.cvData!, title: app.cvFileName || "CV", filename: app.cvFileName || `${stem}_CV` })}>
                    <Eye aria-hidden className="h-4 w-4" /> Preview
                  </Button>
                )}
                <Button size="sm" asChild>
                  <a href={app.cvData} download={app.cvFileName || `${stem}_CV`}><Download aria-hidden className="h-4 w-4" /> Download</a>
                </Button>
              </div>
            </div>
          ) : (
            <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted">No CV uploaded.</p>
          )}
        </div>
      </div>
      <Lightbox preview={preview} onClose={() => setPreview(null)} />
    </Panel>
  );
}

/** "today" / "yesterday" in lower case mid-sentence; dates keep their capitals ("Nov 30"). */
function uploadedLabel(submittedAt: string): string {
  const d = friendlyDate(localDayOf(submittedAt));
  return /^(Today|Yesterday|Tomorrow)$/.test(d) ? d.toLowerCase() : d;
}

function IdImage({ src, side, filename, onView }: { src?: string; side: string; filename: string; onView: (src: string) => void }) {
  const [revealed, setRevealed] = useState(false);

  if (!src) {
    return (
      <div className="grid aspect-[16/10] place-items-center rounded-md border border-dashed border-border text-sm text-muted">
        {side} side not uploaded
      </div>
    );
  }

  return (
    <figure className="overflow-hidden rounded-md border border-border">
      <div className="relative aspect-[16/10] overflow-hidden bg-slate-100 dark:bg-slate-900">
        {/* eslint-disable-next-line @next/next/no-img-element -- data URL from the application */}
        <img src={src} alt={revealed ? `National ID, ${side.toLowerCase()} side` : ""}
          className={revealed ? "h-full w-full object-cover" : "h-full w-full scale-110 object-cover blur-xl"} />
        {revealed ? (
          <button type="button" onClick={() => onView(src)} aria-label={`Open the ${side.toLowerCase()} side full size`}
            className="absolute inset-0 cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600" />
        ) : (
          <button type="button" onClick={() => setRevealed(true)} aria-label={`Reveal the national ID, ${side.toLowerCase()} side`}
            className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-slate-900/70 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-300">
            <Lock aria-hidden className="h-5 w-5" />
            <span className="text-sm font-semibold">Click to reveal</span>
            <span className="text-xs">Sensitive document</span>
          </button>
        )}
      </div>
      <figcaption className="flex items-center justify-between gap-2 border-t border-border bg-surface-card px-3 py-2">
        <span className="text-sm font-medium text-primary">{side} side</span>
        {revealed && (
          <span className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => onView(src)}><Eye aria-hidden className="h-4 w-4" /> View</Button>
            <Button variant="ghost" size="sm" asChild><a href={src} download={filename}><Download aria-hidden className="h-4 w-4" /> Download</a></Button>
            <Button variant="ghost" size="sm" onClick={() => setRevealed(false)} aria-label={`Hide the ${side.toLowerCase()} side`}><EyeOff aria-hidden className="h-4 w-4" /></Button>
          </span>
        )}
      </figcaption>
    </figure>
  );
}
