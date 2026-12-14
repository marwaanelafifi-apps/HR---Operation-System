"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check } from "lucide-react";
import { loadApplications } from "@/lib/job-applications-store";
import { CANDIDATE_STATUS, CANDIDATE_STEPS, findApplication, stepStates, type CandidateView } from "@/lib/application-status";
import { fmtDateGB } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { FormAlert, PublicCard, PUBLIC_INPUT, Spinner } from "@/components/public/public-ui";
import { HRContactLinks } from "@/components/public/support-contact";

export default function ApplicationStatusPage() {
  return <Suspense><StatusPageInner /></Suspense>;
}

function StatusPageInner() {
  const searchParams = useSearchParams();
  const autoRef = searchParams.get("ref") ?? "";
  const [query, setQuery] = useState(autoRef);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [match, setMatch] = useState<CandidateView | "not_found" | null>(null);
  const didAutoSearch = useRef(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  function runSearch(q: string) {
    if (!q.trim()) { setError("Enter your reference number or the email you applied with."); inputRef.current?.focus(); return; }
    setError("");
    setLoading(true);
    // A short pause so the result reads as a fresh answer, not a flicker.
    setTimeout(() => {
      try { setMatch(findApplication(loadApplications(), q) ?? "not_found"); }
      catch { setMatch("not_found"); }
      setLoading(false);
      setTimeout(() => resultRef.current?.focus(), 0);
    }, 300);
  }

  useEffect(() => {
    if (autoRef && !didAutoSearch.current) {
      didAutoSearch.current = true;
      runSearch(autoRef);
    }
    // Runs once for the ?ref= link.
  }, [autoRef]);

  const info = match && match !== "not_found" ? CANDIDATE_STATUS[match.status] : null;

  return (
    <div className="flex flex-1 items-start justify-center">
      <div className="w-full max-w-[560px] space-y-4">
        <PublicCard width="md" title="Check your application" description="Use the reference number from the confirmation screen, or the email you applied with.">
          <form onSubmit={e => { e.preventDefault(); runSearch(query); }} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <FormField label="Reference number or email" htmlFor="status-query" error={error} className="flex-1">
              <Input ref={inputRef} id="status-query" value={query} autoCapitalize="characters" autoComplete="off" spellCheck={false}
                onChange={e => { setQuery(e.target.value); setError(""); }} placeholder="e.g. RA7Q2K1M"
                aria-invalid={!!error} aria-describedby={error ? "status-query-error" : undefined} className={PUBLIC_INPUT} />
            </FormField>
            <Button type="submit" className="h-11 sm:h-10" disabled={loading} aria-busy={loading}>
              {loading && <Spinner />} Check status
            </Button>
          </form>
        </PublicCard>

        <div ref={resultRef} tabIndex={-1} className="outline-none" aria-live="polite">
          {match === "not_found" && !loading && (
            <FormAlert>
              <p className="font-medium">We couldn&apos;t find that application.</p>
              <p className="mt-0.5">Check the reference number (8 letters and digits) or try the email you applied with.</p>
            </FormAlert>
          )}

          {match && match !== "not_found" && info && !loading && (
            <section className="rounded-lg border bg-surface-card p-5 shadow-sm sm:p-8" aria-labelledby="status-title">
              <p className="text-sm text-secondary">{match.name} · {match.jobTitle}</p>
              <p className="mt-0.5 text-[13px] text-muted">
                Reference <span className="font-mono font-medium text-secondary">{match.reference}</span>
                {match.submittedAt ? ` · Applied ${fmtDateGB(match.submittedAt)}` : ""}
              </p>
              <h2 id="status-title" className="mt-4 text-xl font-semibold tracking-tight text-primary">{info.label}</h2>
              <p className="mt-1.5 text-[15px] leading-6 text-secondary">{info.desc}</p>

              <ol className="mt-6 space-y-0" aria-label="Application progress">
                {CANDIDATE_STEPS.map((label, i) => {
                  const state = stepStates(match.status)[i];
                  const shown = i === 4 ? (match.status === "Accepted" ? "Offer made" : match.status === "Rejected" ? "Decision made" : label) : label;
                  return (
                    <li key={label} className="relative flex gap-3 pb-4 last:pb-0" aria-current={state === "current" ? "step" : undefined}>
                      {i < CANDIDATE_STEPS.length - 1 && (
                        <span aria-hidden="true" className={cn("absolute left-[11px] top-6 h-[calc(100%-1.5rem)] w-0.5", state === "done" ? "bg-brand-700 dark:bg-brand-500" : "bg-slate-200 dark:bg-slate-700")} />
                      )}
                      <span aria-hidden="true" className={cn(
                        "relative z-[1] grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-semibold",
                        state === "done" && "bg-brand-700 text-white dark:bg-brand-500 dark:text-brand-950",
                        state === "current" && "border-2 border-brand-700 bg-surface-card text-brand-700 dark:border-brand-400 dark:text-brand-200",
                        state === "upcoming" && "border border-control-off bg-surface-card text-muted",
                      )}>
                        {state === "done" ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
                      </span>
                      <span className={cn("pt-0.5 text-[15px]", state === "upcoming" ? "text-muted" : "font-medium text-primary")}>
                        {shown}
                        <span className="sr-only">{state === "done" ? " (done)" : state === "current" ? " (current step)" : " (not yet)"}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-6 border-t border-muted pt-4 text-[14px] text-muted">Questions? Quote your reference number when you contact HR<HRContactLinks prefix=": " />.</p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
