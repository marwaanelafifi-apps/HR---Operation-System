"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, History, SearchX, Undo2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { SortableHead } from "@/components/ui/sortable-head";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDateGB } from "@/lib/format";
import {
  DEFAULT_HISTORY_SORT, EMPTY_REQUEST_FILTERS, KIND_LABEL, canWithdraw, filterRequestItems, withdrawAuditAction, itemKey, requestCounts, requestSummary, requestWhen, sortRequestItems,
  toRequestItems, toggleRequestSort, type HRRequestItem, type KindFilter, type RequestFilters, type StatusFilter,
} from "@/lib/hr-request-items";
import { loadRequests, onRequestsChanged, withdrawExcuse } from "@/lib/requests-store";
import { logAuditEvent } from "@/lib/audit-log";
import { isOwnRecord } from "@/lib/request-owner-migration";
import { loadHRRequests, onHRRequestsChanged, withdrawHR } from "@/lib/hr-requests-store";
import { KindPill, RequestStatusPill } from "./request-pills";
import { RequestDetailsSheet } from "./request-details-sheet";

/** Everything the signed-in person asked for, with HR's decision and note. */
export function MyRequestsHistory({ onNew }: { onNew: () => void }) {
  const { employeeId, employeeName } = useIdentity();
  const [items, setItems] = useState<HRRequestItem[] | null>(null);
  const [filters, setFilters] = useState<RequestFilters>(EMPTY_REQUEST_FILTERS);
  const [sort, setSort] = useState(DEFAULT_HISTORY_SORT);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState<HRRequestItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => {
      const { excuses } = loadRequests();
      const { vacations, letters } = loadHRRequests();
      // Every request is matched by employee id (legacy records without one, by name).
      const me = { employeeId, employeeName };
      setItems(toRequestItems({
        vacations: vacations.filter(v => v.employeeId === employeeId),
        excuses: excuses.filter(e => isOwnRecord(e, me)),
        letters: letters.filter(l => isOwnRecord(l, me)),
      }, { includeAutoDeducted: true }));
    };
    refresh();
    const a = onRequestsChanged(refresh);
    const b = onHRRequestsChanged(refresh);
    return () => { a(); b(); };
  }, [employeeId, employeeName]);

  const all = useMemo(() => items ?? [], [items]);
  const counts = useMemo(() => requestCounts(all, filters), [all, filters]);
  const shown = useMemo(() => sortRequestItems(filterRequestItems(all, filters), sort), [all, filters, sort]);
  const onSort = (k: Parameters<typeof toggleRequestSort>[1]) => setSort(s => toggleRequestSort(s, k));
  const filtered = filters.kind !== "all" || filters.status !== "all";
  const me = { employeeId, employeeName };
  const open = openKey ? all.find(i => itemKey(i) === openKey) ?? null : null;
  const setOpen = (i: HRRequestItem | null) => setOpenKey(i ? itemKey(i) : null);

  function confirmWithdraw() {
    const i = withdrawing;
    setWithdrawing(null);
    if (!i) return;
    const ok = i.kind === "excuse" ? withdrawExcuse(i.data.id, me) : withdrawHR(i.kind === "leave" ? "vacation" : "letter", i.data.id, me);
    if (!ok) { setNotice("HR decided on this request a moment ago, so it can no longer be withdrawn."); return; }
    logAuditEvent({
      category: "hr", action: withdrawAuditAction(i.kind), actorId: employeeId, actorName: employeeName, subjectId: employeeId, subjectName: employeeName,
      description: `${KIND_LABEL[i.kind]} request withdrawn by ${employeeName}`, details: `${requestSummary(i)} · ${requestWhen(i)}`,
    });
    setNotice(`Withdrawn: ${KIND_LABEL[i.kind].toLowerCase()} request, ${requestWhen(i)}. HR no longer sees it as waiting.`);
  }

  if (!items) return <div className="space-y-3" aria-busy="true" aria-label="Loading your requests"><Skeleton className="h-10 w-full" /><Skeleton className="h-48 w-full" /></div>;
  if (all.length === 0) {
    return <EmptyState className="rounded-lg border border-border bg-surface-card" icon={<History className="h-8 w-8" aria-hidden />}
      title="No requests yet" description="Leave, excuses and HR letters you ask for appear here with HR's decision." action={<Button onClick={onNew}>New request</Button>} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={filters.kind} onValueChange={v => setFilters(f => ({ ...f, kind: v as KindFilter }))}>
          <SelectTrigger aria-label="Request type" className="h-9 w-full text-base sm:w-auto sm:min-w-[10rem] sm:text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            {([["all", "All types"], ["leave", "Leave"], ["excuse", "Excuses"], ["letter", "HR letters"]] as const).map(([k, l]) => <SelectItem key={k} value={k}>{l} ({counts.kind[k]})</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filters.status} onValueChange={v => setFilters(f => ({ ...f, status: v as StatusFilter }))}>
          <SelectTrigger aria-label="Status" className="h-9 w-full text-base sm:w-auto sm:min-w-[10rem] sm:text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            {([["all", "Any status"], ["pending", "Waiting"], ["approved", "Approved"], ["rejected", "Declined"], ["withdrawn", "Withdrawn"]] as const).map(([k, l]) => <SelectItem key={k} value={k}>{l} ({counts.status[k]})</SelectItem>)}
          </SelectContent>
        </Select>
        {filtered && <Button variant="ghost" size="sm" className="h-9" onClick={() => setFilters(EMPTY_REQUEST_FILTERS)}>Clear filters</Button>}
        <p className="ml-auto text-sm text-muted" aria-live="polite">{shown.length} of {all.length}</p>
      </div>

      {notice && (
        <p role="status" className="flex items-center gap-2 rounded-md border border-border bg-surface-card px-3 py-2 text-sm text-secondary">
          <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0 text-muted" />{notice}
          <button type="button" onClick={() => setNotice(null)} className="ml-auto rounded px-1 text-xs font-semibold underline-offset-2 hover:underline">Dismiss</button>
        </p>
      )}

      {shown.length === 0 ? (
        <EmptyState className="rounded-lg border border-border bg-surface-card" icon={<SearchX className="h-8 w-8" aria-hidden />}
          title="No requests match these filters" action={<Button variant="outline" onClick={() => setFilters(EMPTY_REQUEST_FILTERS)}>Clear filters</Button>} />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-lg border border-border bg-surface-card shadow-sm lg:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <SortableHead label="Type" col="type" sort={sort} onSort={onSort} />
                  <SortableHead label="Request" col="date" sort={sort} onSort={onSort} />
                  <SortableHead label="Sent" col="submitted" sort={sort} onSort={onSort} />
                  <SortableHead label="Status" col="status" sort={sort} onSort={onSort} />
                  <TableHead>HR&apos;s note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map(i => (
                  <TableRow key={itemKey(i)} className="cursor-pointer" onClick={() => setOpen(i)}>
                    <TableCell><KindPill kind={i.kind} /></TableCell>
                    <TableCell>
                      <button type="button" onClick={e => { e.stopPropagation(); setOpen(i); }} className="block max-w-[24rem] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
                        <span className="block truncate font-medium text-primary hover:text-link">{requestSummary(i)}</span>
                        <span className="block text-xs tabular-nums text-secondary">{requestWhen(i)}</span>
                      </button>
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums text-secondary">{fmtDateGB(i.data.submittedAt)}</TableCell>
                    <TableCell><RequestStatusPill status={i.data.status} /></TableCell>
                    <TableCell className="max-w-[18rem] truncate text-secondary" dir="auto">{i.data.decisionNote || <span className="text-muted">—</span>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="space-y-2 lg:hidden">
            {shown.map(i => (
              <li key={itemKey(i)}>
                <button type="button" onClick={() => setOpen(i)} className="block w-full rounded-lg border border-border bg-surface-card p-3 text-left shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
                  <span className="flex flex-wrap items-center gap-1.5"><KindPill kind={i.kind} /><RequestStatusPill status={i.data.status} /></span>
                  <span className="mt-2 block font-medium text-primary">{requestSummary(i)}</span>
                  <span className="block text-sm tabular-nums text-secondary">{requestWhen(i)} · sent {fmtDateGB(i.data.submittedAt)}</span>
                  {i.data.decisionNote && <span className="mt-1 block text-sm text-secondary" dir="auto">HR: {i.data.decisionNote}</span>}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <RequestDetailsSheet item={open} onOpenChange={o => { if (!o) setOpen(null); }} showEmployee={false}
        actions={open && canWithdraw(open, me) ? (
          <Button variant="outline" onClick={() => setWithdrawing(open)}><Undo2 aria-hidden className="h-4 w-4" /> Withdraw request</Button>
        ) : undefined} />
      <ConfirmDialog open={withdrawing !== null} onOpenChange={o => { if (!o) setWithdrawing(null); }}
        title="Withdraw this request?"
        description={withdrawing ? `${requestSummary(withdrawing)}, ${requestWhen(withdrawing)}. HR stops seeing it as waiting and it no longer counts against your balance. To ask again, send a new request.` : ""}
        confirmLabel="Withdraw request" cancelLabel="Keep it" onConfirm={confirmWithdraw} />
    </div>
  );
}
