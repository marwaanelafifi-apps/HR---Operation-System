"use client";

import { useEffect, useMemo, useState } from "react";
import { Inbox } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Toolbar, ToolbarFilter } from "@/components/ui/toolbar";
import { loadCRMRequests, onCRMChanged, type CRMRequest } from "@/lib/crm-store";
import { getSalesEmployees } from "@/lib/deals-store";
import { fmtDatePadded, fmtTimeShort, fmtWeekdayDate } from "@/lib/format";
import { filterTeamRequests } from "@/lib/client-lifecycle";
import { ClientContact } from "@/components/meetings/meeting-card";
import { RequestCard } from "@/components/crm/request-card";
import { RequestDetailsDialog } from "@/components/client-lifecycle/request-details-dialog";

/** Team Pipeline › Requests: every client request across the sales team. */
export function AllRequestsWorkspace() {
  const [requests, setRequests] = useState<CRMRequest[]>([]);
  const [agentId, setAgentId] = useState("all");
  const [salesPeople] = useState(getSalesEmployees);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<CRMRequest | null>(null);

  useEffect(() => {
    function refresh() { setRequests(loadCRMRequests()); }
    refresh();
    setReady(true);
    return onCRMChanged(refresh);
  }, []);

  const rows = useMemo(() => filterTeamRequests(requests, agentId), [requests, agentId]);

  if (!ready) return null;

  const agentOptions = [{ value: "all", label: "All sales agents" }, ...salesPeople.map(e => ({ value: e.id, label: e.name }))];

  return (
    <div className="space-y-4">
      <Toolbar>
        <ToolbarFilter value={agentId} onChange={setAgentId} options={agentOptions} />
        <span className="ml-auto text-sm tabular-nums text-muted">{rows.length} request{rows.length !== 1 ? "s" : ""}</span>
      </Toolbar>

      {rows.length === 0 ? (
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
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-xl border border-border bg-surface-card lg:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Date</TableHead>
                  <TableHead className="whitespace-nowrap">Sales agent</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Budget</TableHead>
                  <TableHead>Feedback</TableHead>
                  <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(r => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap">
                      <p className="font-medium tabular-nums text-primary">{fmtDatePadded(r.date)}</p>
                      <p className="text-xs tabular-nums text-muted">{fmtTimeShort(r.submittedAt)}</p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-primary">{r.employeeName}</TableCell>
                    <TableCell className="max-w-[16rem]">
                      <ClientContact name={r.clientName} number={r.clientNumber} size="sm" />
                    </TableCell>
                    <TableCell className="whitespace-nowrap"><Badge tone="default">{r.leadSource}</Badge></TableCell>
                    <TableCell className="whitespace-nowrap font-medium tabular-nums text-primary">{r.budget || "—"}</TableCell>
                    <TableCell className="max-w-xs text-secondary"><span className="line-clamp-2">{r.feedback || "—"}</span></TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" onClick={() => setSelected(r)} aria-label={`Details for ${r.clientName}`}>Details</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Cards below 1024 px: the CRM request card, with the agent and day */}
          <div className="space-y-3 lg:hidden">
            {rows.map(r => <RequestCard key={r.id} req={r} meta={`${r.employeeName} · ${fmtWeekdayDate(r.date)}`} />)}
          </div>
        </>
      )}

      {selected && <RequestDetailsDialog req={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
