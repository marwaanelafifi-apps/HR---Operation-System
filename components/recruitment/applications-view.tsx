"use client";

import { useMemo, useState } from "react";
import { ClipboardList, Columns3, LayoutList, Link2, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Toolbar, ToolbarSearch } from "@/components/ui/toolbar";
import { CATEGORY_DOT } from "@/lib/category-palette";
import { cn } from "@/lib/utils";
import {
  EMPTY_APPLICATION_FILTERS, RECRUITMENT_STATUSES, STATUS_HUE, filterApplications, hasActiveFilters, positionsOf, statusCounts,
  type ApplicationFilters,
} from "@/lib/recruitment";
import type { ApplicationLink, ApplicationStatus, JobApplication } from "@/lib/job-applications-store";
import { ApplicationsList } from "./applications-list";
import { ApplicationsBoard } from "./applications-board";

function FilterSelect({ label, value, onChange, options, className }: {
  label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; className?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className={cn("h-9 w-full gap-2 text-base sm:w-auto sm:min-w-[9.5rem] sm:text-sm", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function ApplicationsView({ apps, links, loaded, onOpen, onShowLinks }: {
  apps: JobApplication[];
  links: ApplicationLink[];
  loaded: boolean;
  onOpen: (app: JobApplication) => void;
  onShowLinks: () => void;
}) {
  const [filters, setFilters] = useState<ApplicationFilters>(EMPTY_APPLICATION_FILTERS);
  const [view, setView] = useState<"list" | "board">("list");
  const set = (patch: Partial<ApplicationFilters>) => setFilters(f => ({ ...f, ...patch }));

  const positions = useMemo(() => positionsOf(apps), [apps]);
  const counts = useMemo(() => statusCounts(apps), [apps]);
  // The board shows every status as a column, so it ignores the status filter.
  const shown = useMemo(
    () => filterApplications(apps, view === "board" ? { ...filters, status: "All" } : filters),
    [apps, filters, view],
  );
  const filtered = hasActiveFilters(filters);

  if (!loaded) {
    return <div className="space-y-3" aria-busy="true"><Skeleton className="h-10 w-full" /><Skeleton className="h-64 w-full" /></div>;
  }

  if (apps.length === 0) {
    return (
      <EmptyState
        className="rounded-lg border border-border bg-surface-card"
        icon={<ClipboardList className="h-8 w-8" aria-hidden />}
        title="No applications yet"
        description="Applications arrive through an application link. Create one and share it with candidates."
        action={<Button onClick={onShowLinks}><Link2 aria-hidden className="h-4 w-4" /> Go to application links</Button>}
      />
    );
  }

  const linkOptions = [{ value: "All", label: "All links" }, ...links.map(l => ({ value: l.token, label: `${l.jobTitle} · ${l.token.slice(-6)}` }))];

  return (
    <div className="space-y-4">
      {/* Pipeline counts: each one filters the list (and they read as a summary). */}
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <div role="group" aria-label="Filter by status" className="flex min-w-max gap-2">
          <StatusChip label="All" count={apps.length} active={filters.status === "All"} onClick={() => set({ status: "All" })} />
          {RECRUITMENT_STATUSES.map(s => (
            <StatusChip key={s} label={s} count={counts[s]} dot={CATEGORY_DOT[STATUS_HUE[s]]}
              active={filters.status === s} disabled={view === "board"}
              onClick={() => set({ status: filters.status === s ? "All" : s })} />
          ))}
        </div>
      </div>

      <Toolbar className="items-stretch sm:items-center">
        <ToolbarSearch value={filters.search} onChange={v => set({ search: v })} placeholder="Search name, email, phone or job" className="w-full sm:w-72" />
        {view === "list" && (
          <FilterSelect label="Status" value={filters.status} onChange={v => set({ status: v as ApplicationStatus | "All" })}
            options={[{ value: "All", label: "All statuses" }, ...RECRUITMENT_STATUSES.map(s => ({ value: s, label: s }))]} />
        )}
        <FilterSelect label="Job title" value={filters.position} onChange={v => set({ position: v })}
          options={[{ value: "All", label: "All job titles" }, ...positions.map(p => ({ value: p, label: p }))]} />
        {links.length > 0 && <FilterSelect label="Application link" value={filters.link ?? "All"} onChange={v => set({ link: v })} options={linkOptions} />}
        <FilterSelect label="CV score" value={filters.score ?? "All"} onChange={v => set({ score: v as ApplicationFilters["score"] })}
          options={[{ value: "All", label: "Any CV score" }, { value: "pass", label: "CV: Pass (4–5)" }, { value: "hold", label: "CV: Hold (2–3)" }, { value: "reject", label: "CV: Reject (1)" }, { value: "unscored", label: "Not scored" }]} />
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <DatePicker value={filters.from ?? ""} onChange={v => set({ from: v })} max={filters.to || undefined} ariaLabel="Applied from" placeholder="Applied from" className="sm:w-40" />
          <DatePicker value={filters.to ?? ""} onChange={v => set({ to: v })} min={filters.from || undefined} ariaLabel="Applied to" placeholder="Applied to" className="sm:w-40" />
        </div>
        {filtered && <Button variant="ghost" size="sm" className="h-9" onClick={() => setFilters(EMPTY_APPLICATION_FILTERS)}>Clear filters</Button>}
        <div role="group" aria-label="View" className="ml-auto flex items-center rounded-md border border-border p-0.5">
          <ViewButton active={view === "list"} onClick={() => setView("list")} icon={<LayoutList aria-hidden className="h-4 w-4" />} label="List" />
          <ViewButton active={view === "board"} onClick={() => setView("board")} icon={<Columns3 aria-hidden className="h-4 w-4" />} label="Board" />
        </div>
      </Toolbar>

      <p className="text-sm text-muted" aria-live="polite">
        {shown.length === apps.length ? `${apps.length} application${apps.length === 1 ? "" : "s"}` : `${shown.length} of ${apps.length} applications`}
      </p>

      {shown.length === 0 ? (
        <EmptyState
          className="rounded-lg border border-border bg-surface-card"
          icon={<SearchX className="h-8 w-8" aria-hidden />}
          title="No applications match these filters"
          description="Change or clear the filters to see more."
          action={<Button variant="outline" onClick={() => setFilters(EMPTY_APPLICATION_FILTERS)}>Clear filters</Button>}
        />
      ) : view === "board" ? (
        <ApplicationsBoard apps={shown} onOpen={onOpen} />
      ) : (
        <ApplicationsList apps={shown} onOpen={onOpen} />
      )}
    </div>
  );
}

function StatusChip({ label, count, dot, active, disabled, onClick }: {
  label: string; count: number; dot?: string; active: boolean; disabled?: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors duration-fast",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:cursor-default",
        active
          ? "border-brand-700 bg-brand-50 text-brand-700 dark:border-brand-300 dark:bg-brand-950 dark:text-brand-300"
          : "border-border bg-surface-card text-secondary hover:border-brand-600 hover:text-primary",
      )}
    >
      {dot && <span aria-hidden className={cn("h-2 w-2 rounded-full", dot)} />}
      {label}
      <span className="tabular-nums text-primary">{count}</span>
    </button>
  );
}

function ViewButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-sm font-medium transition-colors duration-fast",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600",
        active ? "bg-brand-700 text-on-brand dark:bg-brand-300 dark:text-brand-950" : "text-secondary hover:text-primary",
      )}
    >
      {icon} {label}
    </button>
  );
}
