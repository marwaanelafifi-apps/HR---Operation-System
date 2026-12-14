"use client";

import { forwardRef, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { AlertCircle, Check, Eye, EyeOff, Info, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { passwordChecklist } from "@/lib/password-policy";

/** Inputs on public pages are 16 px on phones (no iOS zoom) and 44 px tall to tap. */
export const PUBLIC_INPUT = "h-11 text-base sm:h-10 sm:text-sm";

const WIDTH = { sm: "max-w-[440px]", md: "max-w-[560px]", lg: "max-w-[760px]" } as const;

/** The page's one card. The h1 lives here (the header carries the brand, not a heading). */
export function PublicCard({
  title, description, width = "sm", children, className,
}: {
  title: string;
  description?: ReactNode;
  width?: keyof typeof WIDTH;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("mx-auto w-full", WIDTH[width], className)}>
      <div className="rounded-lg border bg-surface-card p-5 shadow-sm sm:p-8">
        <h1 className="text-balance text-xl font-semibold tracking-tight text-primary sm:text-2xl">{title}</h1>
        {description && <div className="mt-1.5 text-[15px] leading-6 text-secondary">{description}</div>}
        {children && <div className="mt-6">{children}</div>}
      </div>
    </section>
  );
}

const TONE = {
  info: { icon: Info, ring: "bg-info-50 text-info-700 dark:bg-sky-950 dark:text-sky-300" },
  success: { icon: Check, ring: "bg-success-50 text-success-700 dark:bg-emerald-950 dark:text-emerald-300" },
  warning: { icon: AlertCircle, ring: "bg-warning-50 text-warning-700 dark:bg-amber-950 dark:text-amber-300" },
  neutral: { icon: Info, ring: "bg-brand-50 text-brand-700 dark:bg-brand-900 dark:text-brand-200" },
} as const;

/** A final state (expired link, already used, submitted, locked…): what happened and what to do. */
export function StatePanel({
  tone, icon, title, children, actions, width = "sm",
}: {
  tone: keyof typeof TONE;
  icon?: ReactNode;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  width?: keyof typeof WIDTH;
}) {
  const Icon = TONE[tone].icon;
  return (
    <section className={cn("mx-auto w-full", WIDTH[width])}>
      <div className="rounded-lg border bg-surface-card p-6 shadow-sm sm:p-8">
        <span className={cn("grid h-11 w-11 place-items-center rounded-full", TONE[tone].ring)} aria-hidden="true">
          {icon ?? <Icon className="h-5 w-5" />}
        </span>
        <h1 className="mt-4 text-balance text-xl font-semibold tracking-tight text-primary sm:text-2xl">{title}</h1>
        <div className="mt-2 space-y-2 text-[15px] leading-6 text-secondary">{children}</div>
        {actions && <div className="mt-6 flex flex-col gap-2 sm:flex-row">{actions}</div>}
      </div>
    </section>
  );
}

/** Numbered progress: "Step 2 of 3" for screen readers, the step names on screen. */
export function Steps({ steps, current, className }: { steps: readonly string[]; current: number; className?: string }) {
  return (
    <nav aria-label="Progress" className={className}>
      <p className="sr-only">Step {current + 1} of {steps.length}: {steps[current]}</p>
      <ol className="flex items-start gap-1.5" aria-hidden="true">
        {steps.map((label, i) => {
          const state = i < current ? "done" : i === current ? "current" : "upcoming";
          return (
            <li key={label} className="min-w-0 flex-1">
              <span className={cn("block h-1 rounded-full", state === "upcoming" ? "bg-slate-200 dark:bg-slate-700" : "bg-brand-700 dark:bg-brand-500")} />
              <span className={cn(
                "mt-2 hidden text-xs font-medium sm:block",
                state === "current" ? "text-primary" : "text-muted",
              )}>{label}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-xs font-medium text-secondary sm:hidden">Step {current + 1} of {steps.length} · {steps[current]}</p>
    </nav>
  );
}

/** Password input with a Show / Hide button that says what it does. */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { revealLabel?: string }>(
  ({ className, revealLabel = "password", ...props }, ref) => {
    const [shown, setShown] = useState(false);
    return (
      <div className="relative">
        <Input ref={ref} type={shown ? "text" : "password"} className={cn(PUBLIC_INPUT, "pr-12", className)} {...props} />
        <button
          type="button"
          onClick={() => setShown(v => !v)}
          aria-pressed={shown}
          aria-label={shown ? `Hide ${revealLabel}` : `Show ${revealLabel}`}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md text-muted transition-colors duration-fast hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
        >
          {shown ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
    );
  },
);
PasswordInput.displayName = "PasswordInput";

/** The password policy as a live checklist, plus "both entries match" when a confirm field exists. */
export function PasswordChecklist({ id, password, confirm }: { id: string; password: string; confirm?: string }) {
  const rules = passwordChecklist(password);
  const items = confirm === undefined ? rules : [...rules, { key: "match", label: "Both entries match", met: password.length > 0 && password === confirm }];
  const met = items.filter(r => r.met).length;
  return (
    <div id={id} className="rounded-md border border-muted bg-surface-inset p-3">
      <p className="text-xs font-semibold text-secondary">
        Your password needs <span className="sr-only">({met} of {items.length} done)</span>
      </p>
      <ul className="mt-2 grid gap-1.5">
        {items.map(r => (
          <li key={r.key} className={cn("flex items-start gap-2 text-[13px] leading-5", r.met ? "text-success-700 dark:text-emerald-300" : "text-secondary")}>
            <span className={cn("mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full", r.met ? "bg-success-500 text-white" : "border border-control-off")} aria-hidden="true">
              {r.met && <Check className="h-3 w-3" strokeWidth={3} />}
            </span>
            {r.label}
            <span className="sr-only">{r.met ? ": done" : ": not yet"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A form-level message: errors are announced (role=alert), notices politely (role=status). */
export function FormAlert({ tone = "error", children, id, onDismiss }: { tone?: "error" | "info"; children: ReactNode; id?: string; onDismiss?: () => void }) {
  const error = tone === "error";
  return (
    <div
      id={id}
      role={error ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2 rounded-md border px-3 py-2.5 text-sm",
        error ? "border-rose-200 bg-danger-50 text-danger-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200" : "border-sky-200 bg-info-50 text-info-700 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200",
      )}
    >
      {error ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
      <div className="min-w-0 flex-1">{children}</div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="-m-1 rounded p-1 hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** Spinner for buttons that are working. */
export function Spinner() {
  return <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />;
}
