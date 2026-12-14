"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ClientContact } from "@/components/meetings/meeting-card";
import type { CRMRequest } from "@/lib/crm-store";
import type { RequestSort, RequestSortKey, RequestTargetStatus } from "@/lib/client-requests";
import { fmtDatePadded, fmtTimeShort } from "@/lib/format";
import { cn } from "@/lib/utils";

function SortHead({ label, col, sort, onSort, className }: {
  label: string; col: RequestSortKey; sort: RequestSort; onSort: (k: RequestSortKey) => void; className?: string;
}) {
  const active = sort.key === col;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead className={className} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => onSort(col)}
        className="-mx-1 inline-flex items-center gap-1 whitespace-nowrap rounded-sm px-1 uppercase tracking-wide hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
        {label}
        <Icon className={cn("h-3.5 w-3.5", !active && "opacity-40")} aria-hidden />
      </button>
    </TableHead>
  );
}

/**
 * Client requests as a sortable table (1024 px and up). Used by CRM › Client Requests and Team
 * Pipeline › Requests. Rows open the request in `RequestDetailsSheet` through `onOpen`.
 */
export function RequestsTable({
  rows, sort, onSort, statusOf, onOpen, showAgent = true,
}: {
  rows: CRMRequest[];
  sort: RequestSort;
  onSort: (k: RequestSortKey) => void;
  statusOf: (r: CRMRequest) => RequestTargetStatus;
  onOpen: (r: CRMRequest) => void;
  showAgent?: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <SortHead label="Date" col="date" sort={sort} onSort={onSort} />
            {showAgent && <SortHead label="Salesperson" col="agent" sort={sort} onSort={onSort} />}
            <SortHead label="Client" col="client" sort={sort} onSort={onSort} />
            <SortHead label="Source" col="source" sort={sort} onSort={onSort} />
            <SortHead label="Budget" col="budget" sort={sort} onSort={onSort} />
            <SortHead label="Daily target" col="status" sort={sort} onSort={onSort} />
            <TableHead>Feedback</TableHead>
            <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(r => (
            <TableRow key={r.id} className="cursor-pointer" onClick={() => onOpen(r)}>
              <TableCell className="whitespace-nowrap">
                <p className="font-medium tabular-nums text-primary">{fmtDatePadded(r.date)}</p>
                <p className="text-xs tabular-nums text-muted">{fmtTimeShort(r.submittedAt)}</p>
              </TableCell>
              {showAgent && <TableCell className="whitespace-nowrap text-primary"><bdi>{r.employeeName}</bdi></TableCell>}
              <TableCell className="max-w-[16rem]" onClick={e => e.stopPropagation()}>
                <ClientContact name={r.clientName} number={r.clientNumber} size="sm" />
              </TableCell>
              <TableCell className="whitespace-nowrap"><Badge tone="default">{r.leadSource}</Badge></TableCell>
              <TableCell className="whitespace-nowrap font-medium tabular-nums text-primary">{r.budget || "—"}</TableCell>
              <TableCell className="whitespace-nowrap"><StatusPill status={statusOf(r)} /></TableCell>
              <TableCell className="max-w-xs text-secondary"><span className="line-clamp-2" dir="auto">{r.feedback || "—"}</span></TableCell>
              <TableCell className="text-right">
                <Button size="sm" variant="ghost" onClick={e => { e.stopPropagation(); onOpen(r); }} aria-label={`Details for ${r.clientName}`}>Details</Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Loading placeholder shaped like the list: table rows at 1024 px and up, cards below. */
export function RequestsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading requests">
      <div className="hidden space-y-0 overflow-hidden rounded-xl border border-border bg-surface-card lg:block">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex items-center gap-6 border-b border-border px-4 py-4 last:border-b-0">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 flex-1" />
          </div>
        ))}
      </div>
      <div className="space-y-3 lg:hidden">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-36 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
