"use client";

import { useCallback, useState } from "react";
import { Check, ChevronLeft, ClipboardList, Copy, Eye, Mail, Phone, Send } from "lucide-react";
import { WAIcon } from "@/components/ui/wa-icon";
import { avatarBg, friendlyDate, nameInitials } from "@/lib/format";
import type { JobApplication } from "@/lib/job-applications-store";
import { STATUS_COLORS, CARD, FOCUS, BTN, BTN_VARIANTS } from "./shared";
import type { DetailAction, MenuItem } from "./shared";
import { OverflowMenu, Lightbox } from "./ui";
import { waMeUrl, contactGreetingText } from "@/lib/recruitment-messages";

// ── Detail header ────────────────────────────────────────────────────────────

export function DetailHeader({ app, onBack, actions, deleteItem }: {
  app: JobApplication;
  onBack: () => void;
  actions: DetailAction[];
  deleteItem: MenuItem;
}) {
  const [photoOpen, setPhotoOpen] = useState(false);
  const closePhoto = useCallback(() => setPhotoOpen(false), []);

  return (
    <>
    {photoOpen && app.photoData && (
      <Lightbox
        preview={{ src: app.photoData, title: `${app.fullName} — photo`, filename: `${app.fullName.replace(/\s+/g, "_")}_photo` }}
        onClose={closePhoto}
      />
    )}
    <header className={`${CARD} sticky top-16 z-20 p-4 sm:p-5`}>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-start">
        <div className="order-1 min-w-0">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          <button onClick={onBack} aria-label="Back to applications" className={`mt-1 shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200 ${FOCUS}`}>
            <ChevronLeft className="h-5 w-5" />
          </button>
          {app.photoData ? (
            <button
              onClick={() => setPhotoOpen(true)}
              aria-label="View candidate photo full size"
              title="View photo"
              className={`group relative shrink-0 rounded-2xl ${FOCUS}`}
            >
              <img src={app.photoData} alt={`Photo of ${app.fullName}`} className="h-16 w-16 rounded-2xl object-cover ring-1 ring-slate-200 dark:ring-slate-700" />
              <span className="absolute inset-0 grid place-items-center rounded-2xl bg-slate-900/0 transition group-hover:bg-slate-900/35">
                <Eye className="h-4 w-4 text-white opacity-0 transition group-hover:opacity-100" />
              </span>
            </button>
          ) : (
            <div className={`grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-xl font-bold ${avatarBg(app.fullName)}`} aria-hidden="true">
              {nameInitials(app.fullName)}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">{app.fullName}</h2>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_COLORS[app.status]}`}>{app.status}</span>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {app.jobTitle}
              <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
              Applied {friendlyDate(app.submittedAt.slice(0, 10))}
              {app.howDidYouHear && <><span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>via {app.howDidYouHear}</>}
            </p>
            {app.approvedBy && !app.approvalRequired && (
              <p className="mt-1 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                <Check className="h-3.5 w-3.5 text-emerald-600" /> Approved by {app.approvedBy}
              </p>
            )}
            {(() => {
              const done = app.exams.filter(e => e.completedAt);
              if (!done.length) return null;
              const latest = done[done.length - 1];
              const passed = latest.score ? true : false;
              void passed;
              return (
                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                  {done.map(e => (
                    <span key={e.id} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
                      e.score ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                               : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    }`}>
                      <ClipboardList className="h-3 w-3" />
                      {e.title}{e.score ? ` · ${e.score}` : " · Pending"}
                    </span>
                  ))}
                </p>
              );
            })()}
          </div>
        </div>
        </div>

        <div className="order-2 flex flex-wrap gap-2 sm:pl-[52px] xl:order-3 xl:col-span-2">
          {app.email && (
            <ContactChip
              icon={Mail}
              value={app.email}
              href={`mailto:${app.email}`}
              kind="email"
              action={{
                href: `mailto:${app.email}?subject=${encodeURIComponent(`Your application for ${app.jobTitle}`)}&body=${encodeURIComponent(`Dear ${app.fullName.split(" ")[0]},\n\n`)}`,
                label: `Send email to ${app.fullName}`,
                icon: <Send className="h-3.5 w-3.5" />,
                className: "text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-800",
              }}
            />
          )}
          {app.phone && (
            <ContactChip
              icon={Phone}
              value={app.phone}
              href={`tel:${app.phone.replace(/[^\d+]/g, "")}`}
              kind="phone number"
              action={{
                href: waMeUrl(app.phone, contactGreetingText(app)),
                label: `Message ${app.fullName} on WhatsApp`,
                icon: <WAIcon className="h-4 w-4" />,
                className: "text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10",
                external: true,
              }}
            />
          )}
        </div>

        <div className="order-3 hidden flex-wrap items-center gap-2 sm:flex sm:pl-[52px] xl:order-2 xl:flex-nowrap xl:pl-0">
          {actions.map(a => (
            <button key={a.key} onClick={a.onClick} className={`${BTN} ${BTN_VARIANTS[a.variant]}`}>
              <a.icon className="h-4 w-4" /> {a.label}
            </button>
          ))}
          <OverflowMenu placement="down" items={[deleteItem]} />
        </div>
      </div>
    </header>
    </>
  );
}

export type ChipAction = { href: string; label: string; icon: React.ReactNode; className: string; external?: boolean };

export function ContactChip({ icon: Icon, value, href, kind, action }: { icon: typeof Mail; value: string; href: string; kind: string; action?: ChipAction }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard?.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }).catch(() => {});
  }
  return (
    <div className="inline-flex max-w-full items-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-sm dark:border-slate-700 dark:bg-slate-900">
      <a href={href} className={`flex min-w-0 items-center gap-1.5 px-2.5 py-1.5 text-slate-700 hover:text-brand-700 dark:text-slate-200 dark:hover:text-brand-300 ${FOCUS}`}>
        <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span className="truncate">{value}</span>
      </a>
      <button onClick={copy} aria-label={`Copy ${kind}`} title={`Copy ${kind}`} className={`border-l border-slate-200 px-2 py-1.5 text-slate-400 hover:bg-white hover:text-slate-700 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 ${FOCUS}`}>
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
      {action && (
        <a
          href={action.href}
          aria-label={action.label}
          title={action.label}
          {...(action.external ? { target: "_blank", rel: "noreferrer" } : {})}
          className={`grid self-stretch place-items-center border-l border-slate-200 px-2.5 transition dark:border-slate-700 ${action.className} ${FOCUS}`}
        >
          {action.icon}
        </a>
      )}
    </div>
  );
}
