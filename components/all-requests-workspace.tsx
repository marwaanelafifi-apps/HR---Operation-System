"use client";

import { useEffect, useMemo, useState } from "react";
import { Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Toolbar, ToolbarFilter } from "@/components/ui/toolbar";
import { loadCRMRequests, onCRMChanged, type CRMRequest } from "@/lib/crm-store";
import { loadCRMTaskConfig } from "@/lib/crm-task-config";
import { getSalesEmployees } from "@/lib/deals-store";
import { fmtWeekdayDate, todayISO } from "@/lib/format";
import { filterTeamRequests } from "@/lib/client-lifecycle";
import {
  DEFAULT_REQUEST_SORT, dayCountOf, nextSort, requestTargetStatus, requestsPerDay, sortRequests, type RequestSort,
} from "@/lib/client-requests";
import { RequestCard } from "@/components/crm/request-card";
import { RequestDetailsSheet } from "@/components/crm/request-details-sheet";
import { RequestsSkeleton, RequestsTable } from "@/components/crm/requests-table";

/** Team Pipeline › Requests: every client request across the sales team. */
export function AllRequestsWorkspace() {
  const [requests, setRequests] = useState<CRMRequest[]>([]);
  const [target, setTarget] = useState(3);
  const [agentId, setAgentId] = useState("all");
  const [sort, setSort] = useState<RequestSort>(DEFAULT_REQUEST_SORT);
  const [salesPeople] = useState(getSalesEmployees);
  const [today] = useState(todayISO);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<CRMRequest | null>(null);

  useEffect(() => {
    function refresh() {
      setRequests(loadCRMRequests());
      setTarget(loadCRMTaskConfig().requestsTarget);
    }
    refresh();
    setReady(true);
    return onCRMChanged(refresh);
  }, []);

  // Counted over every request, so a person's day status does not change with the filter.
  const perDay = useMemo(() => requestsPerDay(requests), [requests]);
  const statusOf = (r: CRMRequest) => requestTargetStatus(r, perDay, target, today);
  const rows = sortRequests(filterTeamRequests(requests, agentId), sort, statusOf);

  const agentOptions = [{ value: "all", label: "All sales agents" }, ...salesPeople.map(e => ({ value: e.id, label: e.name }))];

  return (
    <div className="space-y-4">
      <Toolbar>
        <ToolbarFilter ariaLabel="Sales agent" value={agentId} onChange={setAgentId} options={agentOptions} />
        {ready && <span className="ml-auto text-sm tabular-nums text-muted">{rows.length} request{rows.length !== 1 ? "s" : ""}</span>}
      </Toolbar>

      {!ready ? <RequestsSkeleton /> : rows.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface-card">
          <EmptyState
            icon={<Inbox className="h-6 w-6" aria-hidden />}
            title={agentId === "all" ? "No client requests yet" : "No requests from this agent"}
            description={agentId === "all" ? "Requests the sales team logs in CRM › Client Requests appear here." : "Pick another agent or show everyone."}
            action={agentId !== "all" ? <Button size="sm" variant="outline" onClick={() => setAgentId("all")}>Show all agents</Button> : undefined}
          />
        </div>
      ) : (
        <>
          <div className="hidden lg:block">
            <RequestsTable rows={rows} sort={sort} onSort={k => setSort(s => nextSort(s, k))} statusOf={statusOf} onOpen={setSelected} />
          </div>
          {/* Cards below 1024 px */}
          <div className="space-y-3 lg:hidden">
            {rows.map(r => (
              <RequestCard key={r.id} req={r} status={statusOf(r)} onOpen={setSelected}
                meta={`${r.employeeName} · ${fmtWeekdayDate(r.date)}`} />
            ))}
          </div>
        </>
      )}

      <RequestDetailsSheet req={selected} onClose={() => setSelected(null)}
        status={selected ? statusOf(selected) : undefined}
        dayCount={selected ? dayCountOf(selected, perDay) : undefined}
        target={target} />
    </div>
  );
}
