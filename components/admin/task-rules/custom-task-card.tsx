"use client";

import { ChevronDown, Lock, Mic, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { CustomTask, Recurrence, TaskLink } from "@/lib/crm-task-config";
import { customTaskSchedule, RECURRENCE_LABEL } from "@/lib/crm-task-rules";
import { cn } from "@/lib/utils";
import { TaskAttachments, TaskLinks } from "./task-resources";

const RECURRENCES: Recurrence[] = ["once", "daily", "weekly", "monthly"];

export type CustomTaskHandlers = {
  onChange: (patch: Partial<CustomTask>) => void;
  onDelete: () => void;
  onAddLink: () => void;
  onChangeLink: (id: string, patch: Partial<TaskLink>) => void;
  onRemoveLink: (id: string) => void;
  onAddFile: (file: File) => void;
  onRemoveFile: (id: string) => void;
};

/** One custom task: a summary row that expands into its form. */
export function CustomTaskCard({ task: t, open, onToggleOpen, onOpenLocks, ...h }: { task: CustomTask; open: boolean; onToggleOpen: () => void; onOpenLocks: () => void } & CustomTaskHandlers) {
  const name = t.labelEn.trim() || "Untitled task";
  const bodyId = `task-${t.id}-body`;
  return (
    <li className={cn(!t.enabled && "bg-surface-page")}>
      <div className="flex items-center gap-3 px-4 py-3">
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={open}
          aria-controls={bodyId}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
        >
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted transition-transform duration-fast", open && "rotate-180")} aria-hidden />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-primary">{name}</span>
            <span className="block text-xs text-muted">
              {customTaskSchedule(t)}{t.lockMode ? " · Integrity lock" : ""}{!t.enabled ? " · Off" : ""}
            </span>
          </span>
        </button>
        <Switch checked={t.enabled} onCheckedChange={v => h.onChange({ enabled: v })} aria-label={`${name} active`} />
        <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 text-muted hover:text-danger-700" onClick={h.onDelete} aria-label={`Delete ${name}`}>
          <Trash2 className="h-4 w-4" aria-hidden />
        </Button>
      </div>

      {open && (
        <div id={bodyId} className="grid gap-4 border-t border-border p-4 sm:grid-cols-2">
          <FormField label="Task name" htmlFor={`${t.id}-name`} className="sm:col-span-2">
            <Input id={`${t.id}-name`} value={t.labelEn} onChange={e => h.onChange({ labelEn: e.target.value })} placeholder="e.g. Daily report" className="text-base sm:text-sm" />
          </FormField>
          <FormField label="Instructions for the salesperson" htmlFor={`${t.id}-desc`} className="sm:col-span-2">
            <Textarea id={`${t.id}-desc`} rows={2} value={t.description} onChange={e => h.onChange({ description: e.target.value })} placeholder="What should the salesperson do or note?" className="text-base sm:text-sm" />
          </FormField>

          <div className="sm:col-span-2"><TaskLinks taskName={name} links={t.links ?? []} onAdd={h.onAddLink} onChange={h.onChangeLink} onRemove={h.onRemoveLink} /></div>
          <div className="sm:col-span-2"><TaskAttachments taskName={name} attachments={t.attachments ?? []} onAdd={h.onAddFile} onRemove={h.onRemoveFile} /></div>

          <FormField label="Start date">
            <DatePicker value={t.startDate ?? ""} onChange={v => h.onChange({ startDate: v })} ariaLabel={`${name} start date`} />
          </FormField>
          <FormField label="Due time (optional)" htmlFor={`${t.id}-due`}>
            <Input id={`${t.id}-due`} type="time" value={t.dueTime ?? ""} onChange={e => h.onChange({ dueTime: e.target.value })} className="text-base sm:text-sm" />
          </FormField>

          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-medium text-primary">Repeats</legend>
            <div role="radiogroup" aria-label={`${name} repeats`} className="mt-2 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {RECURRENCES.map(r => {
                const on = (t.recurrence ?? "once") === r;
                return (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => h.onChange({ recurrence: r })}
                    className={cn(
                      "rounded-md border px-3 py-2 text-sm font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2",
                      on ? "border-brand-700 bg-brand-50 text-brand-800 dark:border-brand-400 dark:bg-brand-950 dark:text-brand-200" : "border-border text-secondary hover:bg-brand-25 dark:hover:bg-slate-800",
                    )}
                  >
                    {RECURRENCE_LABEL[r]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <OptionRow icon={<Lock className="h-4 w-4" aria-hidden />} title="Integrity lock" checked={!!t.lockMode} onChange={v => h.onChange({ lockMode: v })} label={`${name} integrity lock`}>
            Leaving the app or switching tabs during this task locks the submission. A locked person waits until an admin unlocks them in{" "}
            <button type="button" onClick={onOpenLocks} className="rounded-sm font-medium text-link underline-offset-2 hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">Locks</button>.
          </OptionRow>
          <OptionRow icon={<Mic className="h-4 w-4" aria-hidden />} title="Voice answer" checked={!!t.allowVoice} onChange={v => h.onChange({ allowVoice: v })} label={`${name} voice answer`}>
            The salesperson may record a spoken answer instead of typing. Works in Chrome and Edge.
          </OptionRow>
        </div>
      )}
    </li>
  );
}

function OptionRow({ icon, title, checked, onChange, label, children }: {
  icon: React.ReactNode; title: string; checked: boolean; onChange: (v: boolean) => void; label: string; children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 rounded-md border border-border p-3 sm:col-span-2">
      <span className="mt-0.5 text-muted">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-primary">{title}</p>
        <p className="mt-0.5 text-sm text-secondary">{children}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}
