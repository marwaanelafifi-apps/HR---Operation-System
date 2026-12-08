"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { loadRequests, onRequestsChanged, type VisitRequest } from "@/lib/requests-store";
import { CancellationCard, RescheduleCard, VisitCard } from "@/components/meetings/approval-cards";

type StatusFilter = "pending" | "approved" | "rejected" | "cancellation_pending" | "cancelled" | "all";

const statusFilters: { key: StatusFilter; label: string }[] = [
  { key: "pending", label: "Waiting" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Declined" },
  { key: "all", label: "All" },
];

function TabBar<T extends string>({ options, value, onChange }: { options: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-2xl border border-border bg-surface-card p-1">
      {options.map((o) => (
        <button
          key={o.key}
          onClick={() => onChange(o.key)}
          className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition ${value === o.key ? "bg-brand-700 text-white" : "text-slate-500 hover:text-brand-700 dark:text-slate-400"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ApprovalsWorkspace() {
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const refresh = () => { setVisits(loadRequests().visits); };
    refresh();
    setReady(true);
    return onRequestsChanged(refresh);
  }, []);

  const WAITING_STATUSES = ["pending", "cancellation_pending", "reschedule_pending"];
  const items = visits
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((v) => {
      if (statusFilter === "all") return true;
      if (statusFilter === "pending") return WAITING_STATUSES.includes(v.status);
      return v.status === statusFilter;
    });

  const waiting = visits.filter(v => WAITING_STATUSES.includes(v.status)).length;

  return (
    <div className="space-y-5 pb-8">
      <PageHeader
        title="Meeting Approvals"
        description={ready && waiting > 0 ? `${waiting} meeting${waiting !== 1 ? "s" : ""} waiting for a decision.` : "No meetings waiting for a decision."}
      />

      <TabBar options={statusFilters} value={statusFilter} onChange={setStatusFilter} />

      {ready && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border bg-surface-card p-10 text-center">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No meetings here</p>
          <p className="mt-1 text-sm text-slate-500">No meetings match this filter.</p>
        </div>
      )}

      <ul className="grid gap-3 lg:grid-cols-2">
        {items.map((req) => (
          <li key={req.id}>
            {req.status === "cancellation_pending" ? <CancellationCard req={req} /> :
             req.status === "reschedule_pending" ? <RescheduleCard req={req} /> :
             <VisitCard req={req} />}
          </li>
        ))}
      </ul>
    </div>
  );
}
