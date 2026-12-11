"use client";

import type { ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The form card: heading, one-line rule, body, and the submit row that names what is still missing. */
export function RequestFormCard({ id, title, description, children, missing, submitLabel, disabled }: {
  id: string; title: string; description: ReactNode; children: ReactNode; missing?: string; submitLabel: string; disabled?: boolean;
}) {
  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-lg border border-border bg-surface-card shadow-sm">
      <div className="border-b border-border px-4 py-3 sm:px-5">
        <h2 id={`${id}-heading`} className="text-base font-semibold text-primary">{title}</h2>
        <p className="mt-0.5 max-w-[72ch] text-sm text-secondary">{description}</p>
      </div>
      <div className="space-y-5 p-4 sm:p-5">{children}</div>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border px-4 py-3 sm:px-5">
        {missing && <p role="alert" className="mr-auto text-sm text-danger-700 dark:text-rose-300">Still needed: {missing}.</p>}
        <Button type="submit" form={id} disabled={disabled}>{submitLabel}</Button>
      </div>
    </section>
  );
}

/** A radio choice drawn as a card (keyboard: arrow keys move inside the group). */
export function ChoiceCard({ name, value, checked, onChange, title, children }: {
  name: string; value: string; checked: boolean; onChange: () => void; title: ReactNode; children?: ReactNode;
}) {
  return (
    <label className={cn(
      "flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm transition-colors duration-fast has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600",
      checked ? "border-brand-700 bg-brand-50 dark:border-brand-300 dark:bg-brand-950" : "border-border hover:border-brand-600",
    )}>
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="mt-0.5 h-4 w-4 accent-brand-700" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-primary">{title}</span>
        {children && <span className="mt-0.5 block text-secondary">{children}</span>}
      </span>
    </label>
  );
}

/** Shown after sending: what was sent, and the way back to another request or the history. */
export function SubmittedNotice({ title, children, onAnother, onHistory }: { title: string; children: ReactNode; onAnother: () => void; onHistory: () => void }) {
  return (
    <section role="status" className="rounded-lg border border-border bg-surface-card p-6 text-center shadow-sm">
      <CheckCircle2 aria-hidden className="mx-auto h-8 w-8 text-success-700 dark:text-emerald-300" />
      <h2 className="mt-3 text-lg font-semibold text-primary">{title}</h2>
      <p className="mx-auto mt-1 max-w-[60ch] text-sm text-secondary">{children}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button variant="outline" onClick={onHistory}>See my requests</Button>
        <Button onClick={onAnother}>Send another</Button>
      </div>
    </section>
  );
}

/** Side card listing facts (balances, rules). */
export function SideCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside className="h-fit rounded-lg border border-border bg-surface-card p-4 shadow-sm sm:p-5">
      <h2 className="text-sm font-semibold text-primary">{title}</h2>
      <div className="mt-3 space-y-3 text-pretty text-sm text-secondary">{children}</div>
    </aside>
  );
}
