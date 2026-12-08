"use client";

import { CalendarDays, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { MEETING_WAITING_STATUSES, needsClosure } from "@/lib/meetings";
import type { VisitRequest } from "@/lib/requests-store";
import { FilterButtons } from "@/components/meetings/filter-buttons";

export type Tab = "upcoming" | "pending" | "all";
export type StatusFilter = "all" | "needs_closure" | "approved" | "closed" | "declined" | "pending";

export const STATUS_FILTERS: { key: StatusFilter; label: string; match: (v: VisitRequest) => boolean }[] = [
  { key: "all", label: "All", match: () => true },
  { key: "needs_closure", label: "Needs closure", match: v => needsClosure(v) },
  { key: "approved", label: "Approved", match: v => v.status === "approved" && !needsClosure(v) && !v.closed },
  { key: "closed", label: "Closed", match: v => !!v.closed },
  { key: "pending", label: "Waiting", match: v => MEETING_WAITING_STATUSES.has(v.status) },
  { key: "declined", label: "Declined", match: v => v.status === "rejected" },
];

export function MeetingFilters({ tab, onTab, counts, status, onStatus, all }: {
  tab: Tab;
  onTab: (t: Tab) => void;
  counts: Record<Tab, number>;
  status: StatusFilter;
  onStatus: (s: StatusFilter) => void;
  all: VisitRequest[];
}) {
  return (
    <div className="mb-6 space-y-3">
      <FilterButtons<Tab>
        label="Show meetings"
        value={tab}
        onChange={onTab}
        options={[
          { key: "upcoming", label: "Upcoming", count: counts.upcoming },
          { key: "pending", label: "Waiting", count: counts.pending },
          { key: "all", label: "All", count: counts.all },
        ]}
      />
      {tab === "all" && (
        <FilterButtons<StatusFilter>
          label="Filter by status"
          value={status}
          onChange={onStatus}
          options={STATUS_FILTERS.map(f => ({ key: f.key, label: f.label, count: all.filter(f.match).length }))}
        />
      )}
    </div>
  );
}

const EMPTY: Record<Tab, { title: string; body: string }> = {
  upcoming: { title: "No upcoming meetings", body: "Approved meetings for today and later appear here, grouped by day." },
  pending: { title: "Nothing waiting for approval", body: "New requests, reschedules and cancellations you send appear here until management decides." },
  all: { title: "No meetings match", body: "Every meeting you've requested appears here: approved, closed and declined." },
};

export function MeetingsEmpty({ tab, onNew }: { tab: Tab; onNew?: () => void }) {
  const copy = EMPTY[tab];
  return (
    <div className="rounded-xl border border-dashed border-border bg-surface-card">
      <EmptyState
        icon={<CalendarDays className="h-8 w-8" aria-hidden />}
        title={copy.title}
        description={copy.body}
        action={onNew ? <Button onClick={onNew}><Plus className="h-4 w-4" aria-hidden />New meeting</Button> : undefined}
      />
    </div>
  );
}
