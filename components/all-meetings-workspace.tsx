"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Radio, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusPill } from "@/components/ui/status-pill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Toolbar, ToolbarFilter } from "@/components/ui/toolbar";
import { loadRequests, type VisitRequest } from "@/lib/requests-store";
import { getSalesEmployees } from "@/lib/deals-store";
import { fmtDatePadded, timeLabel } from "@/lib/format";
import { meetingStatus } from "@/lib/meetings";
import { filterTeamMeetings, fmtDuration, MEETING_STATUS_FILTERS } from "@/lib/client-lifecycle";
import { ClientContact, MeetingPlace } from "@/components/meetings/meeting-card";
import { DetailsDialog } from "@/components/meetings/details-dialog";
import { useNow } from "@/components/meetings/location-hooks";

function Duration({ v }: { v: VisitRequest }) {
  const now = useNow(30_000);
  if (!v.startedAt) return <span className="text-muted">—</span>;
  return <span className="tabular-nums">{fmtDuration(v.startedAt, v.closedAt, now)}</span>;
}

function TrackLive({ v }: { v: VisitRequest }) {
  if (!v.startedAt || v.closed) return null;
  return (
    <Button asChild size="sm" variant="outline">
      <a href={`/tracking/${v.id}`} target="_blank" rel="noopener noreferrer">
        <Radio className="h-3.5 w-3.5 text-success-700 dark:text-emerald-300" aria-hidden />Track live
      </a>
    </Button>
  );
}

/** Team Pipeline › Meetings: every client meeting across the sales team, read-only. */
export function AllMeetingsWorkspace() {
  const [meetings, setMeetings] = useState<VisitRequest[]>([]);
  const [agentId, setAgentId] = useState("all");
  const [status, setStatus] = useState("all");
  const [salesPeople] = useState(getSalesEmployees);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<VisitRequest | null>(null);

  useEffect(() => {
    function refresh() { setMeetings(loadRequests().visits); }
    refresh();
    setReady(true);
    window.addEventListener("opshub-requests-changed", refresh);
    return () => window.removeEventListener("opshub-requests-changed", refresh);
  }, []);

  const rows = useMemo(
    () => filterTeamMeetings(meetings, { agentId, status }, salesPeople),
    [meetings, agentId, status, salesPeople],
  );

  if (!ready) return null;

  const agentOptions = [{ value: "all", label: "All sales agents" }, ...salesPeople.map(e => ({ value: e.id, label: e.name }))];
  const filtered = agentId !== "all" || status !== "all";

  return (
    <div className="space-y-4">
      <Toolbar>
        <ToolbarFilter value={agentId} onChange={setAgentId} options={agentOptions} />
        <ToolbarFilter value={status} onChange={setStatus} options={MEETING_STATUS_FILTERS} />
        <span className="ml-auto text-sm tabular-nums text-muted">{rows.length} meeting{rows.length !== 1 ? "s" : ""}</span>
      </Toolbar>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface-card">
          <EmptyState
            icon={<CalendarDays className="h-6 w-6" aria-hidden />}
            title={filtered ? "No meetings match these filters" : "No client meetings yet"}
            description={filtered ? "Try another agent or status." : "Meetings the sales team requests appear here."}
            action={filtered ? <Button size="sm" variant="outline" onClick={() => { setAgentId("all"); setStatus("all"); }}>Clear filters</Button> : undefined}
          />
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-xl border border-border bg-surface-card lg:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>When</TableHead>
                  <TableHead>Sales agent</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Project &amp; place</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((m, i) => {
                  const st = meetingStatus(m);
                  return (
                    <TableRow key={`${m.id}-${i}`}>
                      <TableCell className="whitespace-nowrap">
                        <p className="font-medium tabular-nums text-primary">{fmtDatePadded(m.date)}</p>
                        <p className="text-xs tabular-nums text-muted">{m.time ? timeLabel(m.time) : "—"}</p>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-primary">{m.employeeName}</TableCell>
                      <TableCell className="max-w-[16rem]">
                        <ClientContact name={m.clientName} number={m.clientNumber} size="sm" />
                      </TableCell>
                      <TableCell className="max-w-[18rem]">
                        <p className="font-medium text-primary">{m.projectName || "—"}</p>
                        <MeetingPlace zone={m.zone || "—"} location={m.meetingLocation} />
                      </TableCell>
                      <TableCell><StatusPill status={st.label} tone={st.tone} /></TableCell>
                      <TableCell className="whitespace-nowrap text-secondary"><Duration v={m} /></TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <TrackLive v={m} />
                          <Button size="sm" variant="ghost" onClick={() => setSelected(m)} aria-label={`Details for ${m.clientName}, ${m.projectName}`}>
                            Details
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Cards below 1024 px: no sideways scrolling */}
          <ul className="space-y-3 lg:hidden">
            {rows.map((m, i) => {
              const st = meetingStatus(m);
              return (
                <li key={`${m.id}-${i}`} className="rounded-xl border border-border bg-surface-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusPill status={st.label} tone={st.tone} />
                    <span className="text-xs tabular-nums text-muted">{fmtDatePadded(m.date)}{m.time ? ` · ${timeLabel(m.time)}` : ""}</span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-primary">{m.projectName || "—"}</h3>
                  <p className="text-sm text-secondary">{m.employeeName}</p>
                  <div className="mt-3 space-y-1.5">
                    <ClientContact name={m.clientName} number={m.clientNumber} size="sm" />
                    <MeetingPlace zone={m.zone || "—"} location={m.meetingLocation} />
                    {m.startedAt && (
                      <p className="flex items-center gap-2 text-sm text-secondary">
                        <Timer className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
                        <Duration v={m} />{!m.closed && <span className="text-muted">so far</span>}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 flex flex-wrap justify-end gap-2">
                    <TrackLive v={m} />
                    <Button size="sm" variant="outline" onClick={() => setSelected(m)} aria-label={`Details for ${m.clientName}, ${m.projectName}`}>
                      Details
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {selected && <DetailsDialog visit={selected} readOnly onClose={() => setSelected(null)} />}
    </div>
  );
}
