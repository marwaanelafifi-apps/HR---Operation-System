"use client";

import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { describeIssue, MIN_LENGTH, scorePassword } from "@/lib/password-policy";
import { cn } from "@/lib/utils";

const BAR = ["bg-danger-500", "bg-danger-500", "bg-warning-500", "bg-success-500", "bg-success-500"];

/** Optional first password with a strength check. Blank = the person sets their own on the welcome page. */
export function PasswordField({ value, onChange, showPw, onToggleShow }: {
  value: string;
  onChange: (password: string) => void;
  showPw: boolean;
  onToggleShow: () => void;
}) {
  const s = value ? scorePassword(value) : null;
  return (
    <div className="space-y-1.5">
      <label htmlFor="user-password" className="text-sm font-medium text-primary">First password <span className="font-normal text-muted">(optional)</span></label>
      <div className="relative">
        <Input
          id="user-password"
          value={value}
          onChange={e => onChange(e.target.value)}
          type={showPw ? "text" : "password"}
          autoComplete="new-password"
          aria-describedby="user-password-help"
          placeholder="Leave blank, then send a welcome link"
          className="pr-11 text-base sm:text-sm"
        />
        <button
          type="button"
          onClick={onToggleShow}
          aria-label={showPw ? "Hide password" : "Show password"}
          aria-pressed={showPw}
          className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-md text-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
        >
          {showPw ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
        </button>
      </div>
      {s && (
        <div className="rounded-md border border-border bg-surface-page p-2.5" aria-live="polite">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted">Strength</span>
            <span className="font-semibold text-primary">{s.label}</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-border">
            <div className={cn("h-full transition-all duration-normal", BAR[s.score])} style={{ width: `${(s.score / 4) * 100}%` }} />
          </div>
          {s.issues.length > 0 ? (
            <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-secondary">
              {s.issues.map(k => <li key={k}>{describeIssue(k)}</li>)}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-success-700 dark:text-emerald-300">Meets the rules: at least {MIN_LENGTH} characters, upper and lower case, and a digit.</p>
          )}
        </div>
      )}
      <p id="user-password-help" className="text-xs text-muted">Stored only as a one-way hash; nobody can read it back. They must change it at first sign-in.</p>
    </div>
  );
}
