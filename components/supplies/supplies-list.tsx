"use client";

import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SortableHead } from "@/components/ui/sortable-head";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { OfficeSupplyRequest } from "@/lib/office-supplies-store";
import { itemsSummary, type SortDir, type SupplySortKey } from "@/lib/office-supplies-view";
import { fmtDateGB, fmtEGPFull, fmtTimeShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import { StatusControl } from "./status-control";
import { SupplyStatusPill, UrgencyChip } from "./supply-pills";

type Props = {
  rows: OfficeSupplyRequest[];
  showRequester: boolean;
  canManage: boolean;
  canViewCost: boolean;
  onOpen: (r: OfficeSupplyRequest) => void;
  onChanged: (msg: string) => void;
};

/** Sortable table at 1024 px and up. The status Select does not open the row. */
export function SuppliesTable({ rows, showRequester, canManage, canViewCost, onOpen, onChanged, sort, onSort }: Props & {
  sort: { key: SupplySortKey; dir: SortDir };
  onSort: (k: SupplySortKey) => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <SortableHead label="Sent" col="submitted" sort={sort} onSort={onSort} />
            {showRequester && <SortableHead label="Requested by" col="requester" sort={sort} onSort={onSort} />}
            <SortableHead label="Items" col="items" sort={sort} onSort={onSort} />
            <SortableHead label="Urgency" col="urgency" sort={sort} onSort={onSort} />
            <SortableHead label="Status" col="status" sort={sort} onSort={onSort} />
            {canViewCost && <SortableHead label="Cost" col="cost" sort={sort} onSort={onSort} className="text-right" />}
            <TableHead className="text-right"><span className="sr-only">Details</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(r => (
            <TableRow key={r.id} className={cn("cursor-pointer", r.urgency === "Urgent" && r.status !== "Done" && r.status !== "Cancelled" && "bg-rose-50/60 dark:bg-rose-950/30")} onClick={() => onOpen(r)}>
              <TableCell className="whitespace-nowrap">
                <p className="font-medium tabular-nums text-primary">{fmtDateGB(r.createdAt)}</p>
                <p className="text-xs tabular-nums text-muted">{fmtTimeShort(r.createdAt)}</p>
              </TableCell>
              {showRequester && (
                <TableCell className="whitespace-nowrap">
                  <p className="font-medium text-primary">{r.employeeName}</p>
                  <p className="text-xs text-muted">{r.employeeRole}</p>
                </TableCell>
              )}
              <TableCell className="max-w-[22rem]">
                <p className="truncate text-primary" dir="auto">{itemsSummary(r.items)}</p>
                <p className="text-xs text-muted">{r.items.length} item{r.items.length === 1 ? "" : "s"}</p>
              </TableCell>
              <TableCell className="whitespace-nowrap"><UrgencyChip urgency={r.urgency} /></TableCell>
              <TableCell className="whitespace-nowrap" onClick={e => e.stopPropagation()}>
                {canManage ? <StatusControl req={r} onChanged={onChanged} /> : <SupplyStatusPill status={r.status} />}
              </TableCell>
              {canViewCost && (
                <TableCell className="whitespace-nowrap text-right tabular-nums text-primary">{r.cost != null ? fmtEGPFull(r.cost) : <span className="text-muted">—</span>}</TableCell>
              )}
              <TableCell className="text-right">
                <Button size="sm" variant="ghost" onClick={e => { e.stopPropagation(); onOpen(r); }} aria-label={`Details of ${r.employeeName}'s request, ${fmtDateGB(r.createdAt)}`}>
                  Details
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Cards below 1024 px: the whole card opens the details; status is changed there. */
export function SuppliesCards({ rows, showRequester, canViewCost, onOpen }: Props) {
  return (
    <ul className="space-y-3">
      {rows.map(r => (
        <li key={r.id}>
          <button type="button" onClick={() => onOpen(r)}
            className={cn(
              "flex w-full items-start gap-3 rounded-xl border border-border bg-surface-card p-4 text-left transition-colors duration-fast hover:border-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2",
              r.urgency === "Urgent" && r.status !== "Done" && r.status !== "Cancelled" && "border-rose-200 bg-rose-50/60 dark:border-rose-900 dark:bg-rose-950/30",
            )}>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <SupplyStatusPill status={r.status} />
                {r.urgency === "Urgent" && <UrgencyChip urgency="Urgent" />}
              </div>
              <p className="mt-2 font-medium text-primary" dir="auto">{itemsSummary(r.items)}</p>
              <p className="mt-1 text-xs text-muted">
                {showRequester && <>{r.employeeName} · </>}
                <span className="tabular-nums">{fmtDateGB(r.createdAt)}, {fmtTimeShort(r.createdAt)}</span>
                {canViewCost && r.cost != null && <> · <span className="tabular-nums">{fmtEGPFull(r.cost)}</span></>}
              </p>
            </div>
            <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function SuppliesSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading supply requests" className="space-y-3">
      {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
    </div>
  );
}
