"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Copy, Mail, MailPlus, MoreHorizontal, Phone, Trash2, type LucideIcon } from "lucide-react";
import { WAIcon } from "@/components/ui/wa-icon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { friendlyDate } from "@/lib/format";
import { fileStem, localDayOf } from "@/lib/recruitment";
import { contactEmailHref, contactGreetingText, waMeUrl } from "@/lib/recruitment-messages";
import { cn } from "@/lib/utils";
import type { JobApplication } from "@/lib/job-applications-store";
import { AppStatusPill, CandidatePhoto, DueChipPill, useCopy } from "./shared";
import { Lightbox } from "./ui";

export type HeaderAction = {
  key: string;
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  variant?: "default" | "outline" | "danger";
  /** Primary actions are buttons from 640 px; the rest live in the "More" menu. */
  primary?: boolean;
};

/** Previous / next candidate in the list's current filter and sort order. */
export type CandidateNav = {
  prev?: JobApplication;
  next?: JobApplication;
  position: number;
  total: number;
  onGo: (app: JobApplication) => void;
};

/** Sticky (from 640 px) header card: who, where they are in the pipeline, how to reach them, what to do. */
export function DetailHeader({ app, onBack, actions, onDelete, nav }: {
  app: JobApplication;
  onBack: () => void;
  actions: HeaderAction[];
  onDelete: () => void;
  nav?: CandidateNav;
}) {
  const [photoOpen, setPhotoOpen] = useState(false);
  const primary = actions.filter(a => a.primary);
  const secondary = actions.filter(a => !a.primary);

  return (
    <header className="rounded-lg border border-border bg-surface-card p-4 shadow-sm sm:sticky sm:top-16 sm:z-20 sm:p-5">
      <div className="flex items-start gap-3 sm:gap-4">
        <Button variant="ghost" size="icon" className="-ml-1 h-9 w-9 shrink-0" onClick={onBack} aria-label="Back to applications">
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </Button>
        {app.photoData ? (
          <button type="button" onClick={() => setPhotoOpen(true)} aria-label={`View ${app.fullName}'s photo full size`} className="shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
            <CandidatePhoto app={app} size="lg" className="h-16 w-16 sm:h-20 sm:w-20" />
          </button>
        ) : <CandidatePhoto app={app} size="lg" className="h-16 w-16 sm:h-20 sm:w-20" />}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-xl font-semibold tracking-tight text-primary sm:text-2xl"><bdi>{app.fullName}</bdi></h2>
            <AppStatusPill status={app.status} />
            <DueChipPill app={app} />
          </div>
          <p className="mt-1 text-sm text-secondary">
            {app.jobTitle}
            <span aria-hidden className="mx-1.5 text-muted">·</span>
            Applied {friendlyDate(localDayOf(app.submittedAt))}
            {app.howDidYouHear && <><span aria-hidden className="mx-1.5 text-muted">·</span>via {app.howDidYouHear}</>}
          </p>
          {app.approvedBy && <p className="mt-0.5 text-xs text-muted">Approved for interview by {app.approvedBy}</p>}
        </div>

        {nav && nav.position > 0 && <CandidateStepper nav={nav} className="hidden sm:flex" />}

        {/* Phone: every action in one menu. */}
        <div className="sm:hidden">
          <ActionsMenu label="Actions" actions={actions} onDelete={onDelete} icon />
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-wrap gap-2">
          {app.email && (
            <ContactChip icon={Mail} value={app.email} href={`mailto:${app.email}`} kind="email"
              action={{ href: contactEmailHref(app), label: `Write an email to ${app.fullName}`, icon: <MailPlus aria-hidden className="h-4 w-4" /> }} />
          )}
          {app.phone && (
            <ContactChip icon={Phone} value={app.phone} href={`tel:${app.phone.replace(/[^\d+]/g, "")}`} kind="phone number"
              action={{ href: waMeUrl(app.phone, contactGreetingText(app)), label: `Message ${app.fullName} on WhatsApp`, icon: <WAIcon className="h-4 w-4" />, external: true }} />
          )}
        </div>
        <div className="hidden flex-wrap items-center gap-2 sm:flex">
          {primary.map(a => (
            <Button key={a.key} variant={a.variant === "danger" ? "outline" : a.variant ?? "outline"} onClick={a.onSelect}
              className={cn(a.variant === "danger" && "border-rose-300 text-danger-700 dark:border-rose-800 hover:bg-danger-50 dark:text-rose-300 dark:hover:bg-rose-950")}>
              <a.icon aria-hidden className="h-4 w-4" /> {a.label}
            </Button>
          ))}
          <ActionsMenu label="More actions" actions={secondary} onDelete={onDelete} />
        </div>
      </div>

      {nav && nav.position > 0 && <CandidateStepper nav={nav} className="mt-3 flex justify-between border-t border-border pt-3 sm:hidden" />}

      <Lightbox
        preview={photoOpen && app.photoData ? { src: app.photoData, title: `${app.fullName} — photo`, filename: `${fileStem(app.fullName)}_photo` } : null}
        onClose={() => setPhotoOpen(false)}
      />
    </header>
  );
}

function CandidateStepper({ nav, className }: { nav: CandidateNav; className?: string }) {
  const { prev, next, position, total, onGo } = nav;
  return (
    <nav aria-label="Candidates in this list" className={cn("shrink-0 items-center gap-1", className)}>
      <Button variant="outline" size="icon" className="h-9 w-9" disabled={!prev} onClick={() => prev && onGo(prev)}
        aria-label={prev ? `Previous candidate: ${prev.fullName}` : "No previous candidate"} title={prev?.fullName}>
        <ChevronLeft aria-hidden className="h-4 w-4" />
      </Button>
      <span className="px-1.5 text-sm tabular-nums text-secondary" aria-live="polite">{position} of {total}</span>
      <Button variant="outline" size="icon" className="h-9 w-9" disabled={!next} onClick={() => next && onGo(next)}
        aria-label={next ? `Next candidate: ${next.fullName}` : "No next candidate"} title={next?.fullName}>
        <ChevronRight aria-hidden className="h-4 w-4" />
      </Button>
    </nav>
  );
}

function ActionsMenu({ label, actions, onDelete, icon }: { label: string; actions: HeaderAction[]; onDelete: () => void; icon?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size={icon ? "icon" : "default"} className={icon ? "h-9 w-9" : "w-10 px-0"} aria-label={label}>
          <MoreHorizontal aria-hidden className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {actions.length > 0 && <DropdownMenuLabel className="text-xs text-muted">{label}</DropdownMenuLabel>}
        {actions.map(a => (
          <DropdownMenuItem key={a.key} onSelect={a.onSelect} className={cn("gap-2", a.variant === "danger" && "text-danger-700 focus:text-danger-700 dark:text-rose-300")}>
            <a.icon aria-hidden className="h-4 w-4" /> {a.label}
          </DropdownMenuItem>
        ))}
        {actions.length > 0 && <DropdownMenuSeparator />}
        <DropdownMenuItem onSelect={onDelete} className="gap-2 text-danger-700 focus:text-danger-700 dark:text-rose-300">
          <Trash2 aria-hidden className="h-4 w-4" /> Delete application
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type ChipAction = { href: string; label: string; icon: ReactNode; external?: boolean };

/** Value (opens mail / phone), copy button and one action (email draft / WhatsApp). */
export function ContactChip({ icon: Icon, value, href, kind, action }: { icon: LucideIcon; value: string; href: string; kind: string; action: ChipAction }) {
  const [copied, copy] = useCopy();
  const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600";
  return (
    <div className="inline-flex h-9 max-w-full items-stretch overflow-hidden rounded-md border border-border bg-surface-card text-sm">
      <a href={href} className={cn("flex min-w-0 items-center gap-2 px-3 text-primary hover:text-link", focus)}>
        <Icon aria-hidden className="h-4 w-4 shrink-0 text-muted" />
        <span className="truncate">{value}</span>
      </a>
      <button type="button" onClick={() => copy(kind, value)} aria-label={copied ? `${kind} copied` : `Copy ${kind}`} title={`Copy ${kind}`}
        className={cn("grid w-9 place-items-center border-l border-border text-muted hover:bg-brand-25 hover:text-primary dark:hover:bg-slate-800", focus)}>
        {copied ? <Check aria-hidden className="h-4 w-4 text-success-700" /> : <Copy aria-hidden className="h-4 w-4" />}
      </button>
      <a href={action.href} aria-label={action.label} title={action.label} {...(action.external ? { target: "_blank", rel: "noreferrer" } : {})}
        className={cn("grid w-9 place-items-center border-l border-border text-link hover:bg-brand-25 dark:hover:bg-slate-800", focus)}>
        {action.icon}
      </a>
    </div>
  );
}
