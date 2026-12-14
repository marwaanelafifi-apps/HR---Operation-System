"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, ChevronDown, Mic } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { Toolbar, ToolbarFilter, ToolbarSearch } from "@/components/ui/toolbar";
import { UnitTableView } from "@/components/ui/unit-table-editor";
import { loadDailyTasks, onCRMChanged, type DailyTask, type KnowledgeTaskData } from "@/lib/crm-store";
import { fmtTimeShort, fmtWeekdayDateYear } from "@/lib/format";
import { assessmentFields, filterSubmissions, unitRows, type SubmissionFilter } from "@/lib/project-submissions";
import { cn } from "@/lib/utils";

const NO_FILTER: SubmissionFilter = { employee: "all", from: "", to: "", q: "" };

/** Every Projects in Market assessment the team submitted, newest first. Updates live. */
export function KnowledgeSubmissionsTab() {
  const [tasks, setTasks] = useState<DailyTask[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<SubmissionFilter>(NO_FILTER);

  useEffect(() => {
    const refresh = () => setTasks(loadDailyTasks().filter(t => t.taskType === "knowledge").sort((a, b) => b.completedAt.localeCompare(a.completedAt)));
    refresh();
    return onCRMChanged(refresh);
  }, []);

  const people = useMemo(() => Array.from(new Set((tasks ?? []).map(t => t.employeeName))).sort(), [tasks]);
  const list = useMemo(() => filterSubmissions(tasks ?? [], filter), [tasks, filter]);
  const filtered = JSON.stringify(filter) !== JSON.stringify(NO_FILTER);

  if (!tasks) return <Skeleton className="h-64 w-full" aria-label="Loading submissions" />;

  return (
    <Section title="Submissions" description={`${tasks.length} assessment${tasks.length === 1 ? "" : "s"} from ${people.length} ${people.length === 1 ? "person" : "people"}`}>
      <Toolbar className="mb-4">
        <ToolbarSearch value={filter.q} onChange={q => setFilter(f => ({ ...f, q }))} placeholder="Search project, company, area…" ariaLabel="Search submissions" className="w-full sm:w-64" />
        <ToolbarFilter value={filter.employee} onChange={employee => setFilter(f => ({ ...f, employee }))} ariaLabel="Salesperson"
          options={[{ value: "all", label: "All salespeople" }, ...people.map(p => ({ value: p, label: p }))]} />
        <DatePicker value={filter.from} onChange={from => setFilter(f => ({ ...f, from }))} max={filter.to || undefined} ariaLabel="From date" placeholder="From" className="w-full sm:w-40" />
        <DatePicker value={filter.to} onChange={to => setFilter(f => ({ ...f, to }))} min={filter.from || undefined} ariaLabel="To date" placeholder="To" className="w-full sm:w-40" />
        {filtered && <Button variant="ghost" size="sm" onClick={() => setFilter(NO_FILTER)}>Clear filters</Button>}
        <p className="ml-auto text-sm text-muted" aria-live="polite">{list.length} shown</p>
      </Toolbar>

      {list.length === 0 ? (
        filtered
          ? <EmptyState icon={<Building2 className="h-8 w-8" aria-hidden />} title="No submissions match" description="Try another search, person or date range." action={<Button variant="outline" size="sm" onClick={() => setFilter(NO_FILTER)}>Clear filters</Button>} />
          : <EmptyState icon={<Building2 className="h-8 w-8" aria-hidden />} title="No submissions yet" description="Assessments appear here as salespeople complete their Projects in Market task." />
      ) : (
        <ul className="-mx-4 divide-y divide-border border-y border-border last:-mb-4 last:border-b-0">
          {list.map(t => {
            const kd = t.data as KnowledgeTaskData;
            const voice = !!kd.voiceNoteTranscript;
            const isOpen = open === t.id;
            const panelId = `sub-${t.id}`;
            const a = kd.assessment;
            return (
              <li key={t.id}>
                <button type="button" onClick={() => setOpen(isOpen ? null : t.id)} aria-expanded={isOpen} aria-controls={panelId}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-brand-25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 dark:hover:bg-slate-800">
                  <ChevronDown className={cn("mt-0.5 h-4 w-4 shrink-0 text-muted transition-transform duration-fast", isOpen && "rotate-180")} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-primary">
                      {voice ? "Voice note" : a?.projectName || "Untitled project"}
                      {!voice && a?.companyName && <span className="font-normal text-secondary"> · {a.companyName}</span>}
                    </span>
                    <span className="block text-xs text-muted">{t.employeeName} · {fmtWeekdayDateYear(t.date)} · {fmtTimeShort(t.completedAt)}</span>
                  </span>
                  {voice && <Badge tone="info"><Mic className="mr-1 h-3 w-3" aria-hidden />Voice</Badge>}
                </button>
                {isOpen && (
                  <div id={panelId} className="space-y-4 border-t border-border bg-surface-page px-4 py-4 sm:px-11">
                    {voice ? (
                      <div>
                        <p className="text-xs font-semibold text-secondary">Voice note · {kd.voiceNoteLanguage === "ar" ? "Arabic" : "English"}</p>
                        <p className="mt-1 text-sm leading-6 text-primary" dir={kd.voiceNoteLanguage === "ar" ? "rtl" : "ltr"}>{kd.voiceNoteTranscript}</p>
                      </div>
                    ) : (
                      <>
                        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
                          {assessmentFields(a).map(f => (
                            <div key={f.label} className="min-w-0">
                              <dt className="text-xs font-semibold text-secondary">{f.label}</dt>
                              <dd dir="auto" className="whitespace-pre-line break-words text-primary text-start">{f.value}</dd>
                            </div>
                          ))}
                        </dl>
                        {unitRows(a).length > 0 && (
                          <div>
                            <p className="mb-1.5 text-xs font-semibold text-secondary">Unit types, areas and prices</p>
                            <UnitTableView rows={unitRows(a)} compact />
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
