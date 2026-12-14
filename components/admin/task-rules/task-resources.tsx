"use client";

import { Link2, Paperclip, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TaskAttachment, TaskLink } from "@/lib/crm-task-config";
import { formatBytes } from "@/lib/crm-task-rules";

/** Optional links shown with a custom task. */
export function TaskLinks({ taskName, links, onAdd, onChange, onRemove }: {
  taskName: string;
  links: TaskLink[];
  onAdd: () => void;
  onChange: (id: string, patch: Partial<TaskLink>) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <legend className="text-sm font-medium text-primary">Links <span className="font-normal text-muted">(optional)</span></legend>
        <Button variant="outline" size="sm" onClick={onAdd}><Plus className="h-3.5 w-3.5" aria-hidden /> Add link</Button>
      </div>
      {links.map((l, i) => (
        <div key={l.id} className="flex items-start gap-2">
          <Link2 className="mt-3 h-4 w-4 shrink-0 text-muted" aria-hidden />
          <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
            <Input value={l.label} onChange={e => onChange(l.id, { label: e.target.value })} placeholder="Label, e.g. Project brochure" aria-label={`${taskName} link ${i + 1} label`} className="text-base sm:text-sm" />
            <Input type="url" value={l.url} onChange={e => onChange(l.id, { url: e.target.value })} placeholder="https://…" aria-label={`${taskName} link ${i + 1} address`} className="text-base sm:text-sm" />
          </div>
          <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0" onClick={() => onRemove(l.id)} aria-label={`Remove link ${i + 1}`}>
            <X className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      ))}
    </fieldset>
  );
}

/** Optional files shown with a custom task (kept in this browser as data URLs). */
export function TaskAttachments({ taskName, attachments, onAdd, onRemove }: {
  taskName: string;
  attachments: TaskAttachment[];
  onAdd: (file: File) => void;
  onRemove: (id: string) => void;
}) {
  const inputId = `att-${taskName.replace(/\W+/g, "-")}-${attachments.length}`;
  return (
    <fieldset className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <legend className="text-sm font-medium text-primary">Files <span className="font-normal text-muted">(optional)</span></legend>
        <label
          htmlFor={inputId}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium text-primary transition-colors duration-fast hover:bg-brand-50 focus-within:ring-2 focus-within:ring-brand-600 focus-within:ring-offset-2 dark:hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden /> Add file
          <input id={inputId} type="file" className="sr-only" onChange={e => { const f = e.target.files?.[0]; if (f) onAdd(f); e.target.value = ""; }} />
        </label>
      </div>
      {attachments.map(a => (
        <div key={a.id} className="flex items-center gap-3 rounded-md border border-border px-3 py-2">
          <Paperclip className="h-4 w-4 shrink-0 text-muted" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-sm text-primary"><bdi>{a.name}</bdi></span>
          <span className="shrink-0 text-xs tabular-nums text-muted">{formatBytes(a.sizeBytes)}</span>
          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => onRemove(a.id)} aria-label={`Remove ${a.name}`}>
            <X className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      ))}
    </fieldset>
  );
}
