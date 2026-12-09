"use client";

import { useEffect, useMemo, useState } from "react";
import { Inbox, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { DatePicker } from "@/components/ui/date-picker";
import { Toolbar, ToolbarSearch } from "@/components/ui/toolbar";
import { SalespersonFilter } from "@/components/crm/salesperson-filter";
import { loadCRMRequests, onCRMChanged, type CRMRequest } from "@/lib/crm-store";
import { loadCRMTaskConfig } from "@/lib/crm-task-config";
import { getSalesEmployees } from "@/lib/deals-store";
import { fmtWeekdayDate, todayISO } from "@/lib/format";
import {
  DEFAULT_REQUEST_SORT, dayCountOf, filterRequests, isFiltered, nextSort, requestTargetStatus, requestsPerDay, sortRequests,
  type RequestSort,
} from "@/lib/client-requests";
import { RequestCard } from "@/components/crm/request-card";
import { RequestDetailsSheet } from "@/components/crm/request-details-sheet";
import { RequestsSkeleton, RequestsTable } from "@/components/crm/requests-table";

/** Team Pipeline › Requests: every client request across the sales team. */
export function AllRequestsWorkspace() {
  const [requests, setRequests] = useState<CRMRequest[]>([]);
  const [target, setTarget] = useState(3);
  const [agentId, setAgentId] = useState("all");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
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
  const filter = { q, status: "all" as const, from, to, agentId };
  const rows = sortRequests(filterRequests(requests, filter, statusOf), sort, statusOf);
  const filtered = isFiltered(filter);
  const personName = salesPeople.find(p => p.id === agentId)?.name ?? "this salesperson";

  function clearFilters() {
    setQ(""); setFrom(""); setTo(""); setAgentId("all");
  }

  return (
    <div className="space-y-4">
      <Toolbar>
        <ToolbarSearch value={q} onChange={setQ} placeholder="Search client, phone, notes…" ariaLabel="Search requests" className="w-full sm:w-64" />
        <SalespersonFilter value={agentId} onChange={setAgentId} people={salesPeople} />
        <div className="flex items-center gap-2" role="group" aria-label="Date range">
          <DatePicker value={from} onChange={setFrom} max={to || undefined} placeholder="From" ariaLabel="From date" className="w-[9.5rem]" />
          <span className="text-sm text-muted" aria-hidden>–</span>
          <DatePicker value={to} onChange={setTo} min={from || undefined} placeholder="To" ariaLabel="To date" className="w-[9.5rem]" />
        </div>
        {filtered && <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>}
        {ready && <span className="ml-auto text-sm tabular-nums text-muted" aria-live="polite">{rows.length} request{rows.length !== 1 ? "s" : ""}</span>}
      </Toolbar>

      {!ready ? <RequestsSkeleton /> : rows.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface-card">
          {q.trim() || from || to ? (
            <EmptyState
              icon={<SearchX className="h-6 w-6" aria-hidden />}
              title="No requests match these filters"
              description="Try another search, salesperson or date range."
              action={<Button size="sm" variant="outline" onClick={clearFilters}>Clear filters</Button>}
            />
          ) : (
            <EmptyState
              icon={<Inbox className="h-6 w-6" aria-hidden />}
              title={agentId === "all" ? "No client requests yet" : `No requests from ${personName} yet`}
              description={agentId === "all" ? "Requests the sales team logs in CRM › Client Requests appear here." : "Pick another salesperson or show everyone."}
              action={agentId !== "all" ? <Button size="sm" variant="outline" onClick={() => setAgentId("all")}>Show all salespeople</Button> : undefined}
            />
          )}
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
