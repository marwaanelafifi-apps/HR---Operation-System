"use client";

import { useState, type KeyboardEvent } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { setScreeningScore } from "@/lib/job-applications-store";
import { SCREENING_LABEL, screeningDecisionFor, type ScreeningDecision } from "@/lib/recruitment";

const DECISION_TONE: Record<ScreeningDecision, string> = {
  pass: "text-success-700 dark:text-emerald-300",
  hold: "text-warning-700 dark:text-amber-300",
  reject: "text-danger-700 dark:text-rose-300",
};

const HINT = "CV shortlist: 4–5 stars pass, 2–3 hold, 1 reject";

/**
 * CV shortlist score as a labelled radio group (click or arrow keys). Saving is immediate, as before.
 * `readOnly` shows the score without controls.
 */
export function ScreeningStars({ appId, applicant, score, decision, readOnly, size = "sm" }: {
  appId: string;
  applicant: string;
  score?: number;
  decision?: ScreeningDecision;
  readOnly?: boolean;
  size?: "sm" | "md";
}) {
  const [hover, setHover] = useState(0);
  const current = score ?? 0;
  const icon = size === "md" ? "h-5 w-5" : "h-4 w-4";

  function rate(s: number) {
    setScreeningScore(appId, s, screeningDecisionFor(s));
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); rate(Math.min(5, current + 1)); }
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); rate(Math.max(1, current - 1)); }
  }

  const label = decision ? <span className={cn("text-xs font-semibold", DECISION_TONE[decision])}>{SCREENING_LABEL[decision]}</span> : null;

  if (readOnly) {
    return (
      <span className="inline-flex items-center gap-1.5" aria-label={current ? `CV score ${current} of 5${decision ? `, ${SCREENING_LABEL[decision]}` : ""}` : "CV not scored"}>
        <span aria-hidden className="flex">
          {[1, 2, 3, 4, 5].map(s => <Star key={s} className={cn(icon, s <= current ? "fill-amber-400 text-amber-500" : "text-slate-300 dark:text-slate-600")} />)}
        </span>
        {current ? label : <span className="text-xs text-muted">Not scored</span>}
      </span>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5" title={HINT}>
      <div role="radiogroup" aria-label={`CV score for ${applicant}`} onKeyDown={onKey} className="flex" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map(s => {
          const lit = (hover || current) >= s;
          return (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={current === s}
              aria-label={`${s} star${s === 1 ? "" : "s"} (${SCREENING_LABEL[screeningDecisionFor(s)]})`}
              tabIndex={current ? (current === s ? 0 : -1) : (s === 1 ? 0 : -1)}
              onMouseEnter={() => setHover(s)}
              onClick={e => { e.stopPropagation(); rate(s); }}
              className="rounded-sm p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
            >
              <Star aria-hidden className={cn(icon, "transition-colors duration-fast", lit ? "fill-amber-400 text-amber-500" : "text-slate-300 hover:text-amber-400 dark:text-slate-600")} />
            </button>
          );
        })}
      </div>
      {current ? label : <span className="text-xs text-muted">Not scored</span>}
    </div>
  );
}
