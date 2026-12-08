"use client";

import { useEffect, useMemo, useState } from "react";
import { Inbox } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { loadRequests, onRequestsChanged, type VisitRequest } from "@/lib/requests-store";
import { approvalCounts, filterApprovals, kindCounts, type ApprovalStatusFilter, type ApprovalTypeFilter } from "@/lib/meetings";
import { FilterButtons } from "@/components/meetings/filter-buttons";
import { ApprovalCard } from "@/components/meetings/approval-card";

const EMPTY: Record<ApprovalStatusFilter, string> = {
  waiting: "Nothing is waiting for a decision. New meeting, reschedule and cancellation requests land here.",
  approved: "No approved requests match these filters.",
  declined: "No declined requests match these filters.",
  all: "No meeting requests match these filters.",
};

/** Outside-meeting approvals only. Leave, excuse and letter requests live in HR Management › Approvals. */
export function ApprovalsWorkspace() {
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [status, setStatus] = useState<ApprovalStatusFilter>("waiting");
  const [type, setType] = useState<ApprovalTypeFilter>("all");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const refresh = () => setVisits(loadRequests().visits);
    refresh();
    setReady(true);
    return onRequestsChanged(refresh);
  }, []);

  const items = useMemo(() => filterApprovals(visits, status, type), [visits, status, type]);
  const byStatus = approvalCounts(visits, type);
  const byKind = kindCounts(visits, status);
  const waiting = approvalCounts(visits, "all").waiting;

  return (
    <div>
      <PageHeader
        title="Meeting Approvals"
        description={!ready ? undefined : waiting > 0 ? `${waiting} request${waiting === 1 ? "" : "s"} waiting for your decision, soonest meeting first.` : "No requests waiting for a decision."}
      />

      <div className="mb-6 space-y-3">
        <FilterButtons<ApprovalStatusFilter>
          label="Filter by decision"
          value={status}
          onChange={setStatus}
          options={[
            { key: "waiting", label: "Waiting", count: byStatus.waiting },
            { key: "approved", label: "Approved", count: byStatus.approved },
            { key: "declined", label: "Declined", count: byStatus.declined },
            { key: "all", label: "All", count: byStatus.all },
          ]}
        />
        <FilterButtons<ApprovalTypeFilter>
          label="Filter by request type"
          value={type}
          onChange={setType}
          options={[
            { key: "all", label: "All types", count: byKind.all },
            { key: "visit", label: "Meetings", count: byKind.visit },
            { key: "reschedule", label: "Reschedules", count: byKind.reschedule },
            { key: "cancellation", label: "Cancellations", count: byKind.cancellation },
          ]}
        />
      </div>

      {ready && items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface-card">
          <EmptyState icon={<Inbox className="h-8 w-8" aria-hidden />} title="Nothing here" description={EMPTY[status]} />
        </div>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {items.map(req => <li key={req.id}><ApprovalCard req={req} /></li>)}
        </ul>
      )}
    </div>
  );
}
