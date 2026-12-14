"use client";

import { createContext, useContext, type ReactNode } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Label above value, never pushed to opposite edges. Empty values show "—". */
export function Fact({ label, value, full, href }: { label: string; value?: ReactNode; full?: boolean; href?: string }) {
  const empty = value === undefined || value === null || value === "";
  return (
    <div className={cn("min-w-0", full && "sm:col-span-2")}>
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-1 break-words text-sm text-primary">
        {empty ? <span className="text-muted">—</span>
          : href ? <a href={href} className="text-link underline-offset-4 hover:text-link-hover hover:underline">{value}</a>
          : value}
      </dd>
    </div>
  );
}

/** Two-column definition grid (one column on phones). */
export function FactGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn("grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2", className)}>{children}</dl>;
}

/** Heading level of Panel titles (3 by default; a page whose header is the h1 sets 2). */
export const PanelLevelContext = createContext<2 | 3>(3);

/** Card with a heading; the body is the card (no card inside a card). */
export function Panel({ title, description, actions, children, className, id }: {
  title: string; description?: string; actions?: ReactNode; children: ReactNode; className?: string; id?: string;
}) {
  const H = useContext(PanelLevelContext) === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby={id} className={cn("rounded-lg border border-border bg-surface-card p-4 shadow-sm sm:p-5", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <H id={id} className="text-base font-semibold text-primary">{title}</H>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export type PreviewItem = { src: string; title: string; filename: string };

/** Full-size view of a photo, ID image or PDF, with Download. */
export function Lightbox({ preview, onClose }: { preview: PreviewItem | null; onClose: () => void }) {
  return (
    <Dialog open={!!preview} onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="flex max-h-[92vh] max-w-5xl flex-col gap-3 p-4 sm:p-5">
        {preview && (
          <>
            <DialogHeader className="pr-8">
              <DialogTitle className="truncate text-base"><bdi>{preview.title}</bdi></DialogTitle>
              <DialogDescription className="sr-only">Full-size preview with a download button.</DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-auto rounded-md bg-slate-100 p-2 dark:bg-slate-900">
              {preview.src.startsWith("data:application/pdf") ? (
                <iframe src={preview.src} title={preview.title} className="h-[70vh] w-full rounded" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- data URL from the application
                <img src={preview.src} alt={preview.title} className="mx-auto max-h-[70vh] w-auto rounded object-contain" />
              )}
            </div>
            <div className="flex justify-end">
              <Button asChild>
                <a href={preview.src} download={preview.filename}><Download aria-hidden className="h-4 w-4" /> Download</a>
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Tinted notice row (success / info / warning / danger) with an optional action. */
export function Notice({ tone, title, children, action, live }: {
  tone: "success" | "info" | "warning" | "danger"; title: string; children?: ReactNode; action?: ReactNode;
  /** Announce it (role="status"): only for notices that appear after an action. */
  live?: boolean;
}) {
  const tones = {
    success: "border-emerald-200 dark:border-emerald-900 bg-success-50 text-success-700 dark:bg-emerald-950 dark:text-emerald-300",
    info: "border-blue-200 dark:border-blue-900 bg-info-50 text-info-700 dark:bg-blue-950 dark:text-blue-300",
    warning: "border-amber-200 dark:border-amber-900 bg-warning-50 text-warning-700 dark:bg-amber-950 dark:text-amber-300",
    danger: "border-rose-200 dark:border-rose-900 bg-danger-50 text-danger-700 dark:bg-rose-950 dark:text-rose-300",
  };
  return (
    <div role={live ? "status" : undefined} className={cn("flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3", tones[tone])}>
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        {children && <div className="mt-0.5 text-sm">{children}</div>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}
