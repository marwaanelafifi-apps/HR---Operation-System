"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, ClipboardCheck, SearchX, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { SortableHead } from "@/components/ui/sortable-head";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { Toolbar, ToolbarSearch } from "@/components/ui/toolbar";
import { KindPill, RequestStatusPill } from "@/components/requests/request-pills";
import { RequestDetailsSheet } from "@/components/requests/request-details-sheet";
import { DecisionDialog, type Decision } from "@/components/requests/decision-dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { MonthEndSection } from "@/components/finance/month-end-section";
import { BulkApproveDialog } from "./bulk-approve-dialog";
import { DecisionContext, overlapsFor } from "./decision-context";
import { closedReason } from "@/lib/payroll-store";
import { logAuditEvent } from "@/lib/audit-log";
import { fmtDateGB } from "@/lib/format";
import {
  DEFAULT_QUEUE_SORT, KIND_LABEL, decisionAuditAction, filterRequestItems, itemKey, requestCounts, requestSummary, requestWhen,
  sortRequestItems, toRequestItems, toggleRequestSort, type HRRequestItem, type KindFilter, type RequestFilters, type StatusFilter,
} from "@/lib/hr-request-items";
import { decide, loadRequests, onRequestsChanged } from "@/lib/requests-store";
import { decideHR, loadHRRequests, onHRRequestsChanged, type VacationRequest } from "@/lib/hr-requests-store";
import { hasPermission } from "@/lib/permissions-store";
import { loadUnmatchedOwners, type UnmatchedRecord } from "@/lib/request-owner-migration";
import { cn } from "@/lib/utils";

const STATUS_CHIPS: { key: StatusFilter; label: string }[] = [
  { key: "pending", label: "Waiting" }, { key: "approved", label: "Approved" }, { key: "rejected", label: "Declined" }, { key: "withdrawn", label: "Withdrawn" }, { key: "all", label: "All" },
];
const KIND_OPTIONS: { key: KindFilter; label: string }[] = [
  { key: "all", label: "All types" }, { key: "leave", label: "Leave" }, { key: "excuse", label: "Excuses" }, { key: "letter", label: "HR letters" },
];

/**
 * HR › Approvals: one review queue for leave, excuse and HR-letter requests. Filters by type and
 * status, sortable table (cards below 1024 px), details in a Sheet, and every decision goes
 * through a Dialog (declining needs a reason). Decisions need the "hr_manage" switch (Phase 6e).
 * Phase 6d A7: the sheet shows the person's balance and overlapping leave while deciding; leave
 * that overlaps is flagged in the list; waiting requests can be approved in bulk (never declined).
 */
export function HRApprovalsTab() {
  const identity = useIdentity();
  const canManage = hasPermission(identity.employeeRole, "hr_manage");
  const [items, setItems] = useState<HRRequestItem[]>([]);
  const [vacations, setVacations] = useState<VacationRequest[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<HRRequestItem[] | null>(null);
  const [ready, setReady] = useState(false);
  const [filters, setFilters] = useState<RequestFilters>({ kind: "all", status: "pending", search: "" });
  const [sort, setSort] = useState(DEFAULT_QUEUE_SORT);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<{ item: HRRequestItem; decision: Decision } | null>(null);
  const [done, setDone] = useState<{ text: string; tone: "success" | "danger" } | null>(null);
  const [unmatched, setUnmatched] = useState<UnmatchedRecord[]>([]);
  const [monthEnd, setMonthEnd] = useState(false);

  useEffect(() => {
    const refresh = () => {
      const { excuses } = loadRequests();
      const { vacations, letters } = loadHRRequests();
      setItems(toRequestItems({ vacations, excuses, letters }));
      setVacations(vacations);
    };
    refresh();
    setUnmatched(loadUnmatchedOwners(window.localStorage).filter(u => u.store !== "excuseBalances"));
    setReady(true);
    const a = onHRRequestsChanged(refresh);
    const b = onRequestsChanged(refresh);
    return () => { a(); b(); };
  }, []);

  const counts = useMemo(() => requestCounts(items, filters), [items, filters]);
  const shown = useMemo(() => sortRequestItems(filterRequestItems(items, filters), sort), [items, filters, sort]);
  const open = openKey ? items.find(i => itemKey(i) === openKey) ?? null : null;
  const set = (patch: Partial<RequestFilters>) => setFilters(f => ({ ...f, ...patch }));
  // An excuse in a month whose payroll is closed can no longer be decided (rules of 2026-12-12, section 6).
  const canDecide = (i: HRRequestItem) => i.data.status === "pending" && canManage && (i.kind !== "excuse" || !closedReason(i.data.date));
  const flagged = useMemo(() => new Set(items.filter(i => i.data.status === "pending" && overlapsFor(i, vacations).length > 0).map(itemKey)), [items, vacations]);
  const selectable = shown.filter(canDecide);
  const selectedItems = selectable.filter(i => selected.has(itemKey(i)));
  const allSelected = selectable.length > 0 && selectedItems.length === selectable.length;
  const toggle = (k: string) => setSelected(s => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(selectable.map(itemKey)));

  /** Records one decision: store, audit trail. Shared by the single and the bulk path. */
  function applyDecision(item: HRRequestItem, decision: Decision, note: string) {
    if (item.kind === "excuse" && !decide("excuse", item.data.id, decision, note)) return;
    else decideHR(item.kind === "leave" ? "vacation" : "letter", item.data.id, decision, note);
    const typeLabel = item.kind === "excuse" ? "Excuse request" : item.kind === "leave" ? "Leave request" : "HR letter request";
    logAuditEvent({
      category: "hr", action: decisionAuditAction(item.kind, decision),
      actorId: identity.employeeId, actorName: identity.employeeName, subjectName: item.data.employeeName,
      description: `${typeLabel} ${decision === "approved" ? "approved" : "declined"}: ${item.data.employeeName}`,
      details: note ? `Note: ${note}` : undefined,
    });
  }

  function confirmDecision(note: string) {
    if (!deciding) return;
    const { item, decision } = deciding;
    applyDecision(item, decision, note);
    setSelected(s => { const n = new Set(s); n.delete(itemKey(item)); return n; });
    setDone({ tone: decision === "approved" ? "success" : "danger", text: `${decision === "approved" ? "Approved" : "Declined"} ${item.data.employeeName}'s ${KIND_LABEL[item.kind].toLowerCase()} request.` });
    setDeciding(null);
    setOpenKey(null);
  }

  function confirmBulk(note: string, keys: ReadonlySet<string>) {
    const list = (bulk ?? []).filter(i => keys.has(itemKey(i))).filter(canDecide);
    list.forEach(i => applyDecision(i, "approved", note));
    setDone({ tone: "success", text: `Approved ${list.length} request${list.length === 1 ? "" : "s"}: ${[...new Set(list.map(i => i.data.employeeName))].join(", ")}.` });
    setBulk(null);
    setSelected(new Set());
  }

  const overlapChip = (i: HRRequestItem) => flagged.has(itemKey(i)) && (
    <span className="inline-flex items-center gap-1 rounded-full bg-warning-50 px-2 py-0.5 text-xs font-semibold text-warning-700 dark:bg-amber-950 dark:text-amber-300">
      <AlertTriangle aria-hidden className="h-3 w-3" />Overlaps
    </span>
  );

  const actionsFor = (i: HRRequestItem, size: "sm" | "default" = "sm") => {
    if (i.data.status !== "pending") return null;
    if (!canDecide(i)) return <span className="text-xs text-muted">Excuse decisions are off for your role</span>;
    return (
      <div className="flex items-center gap-1.5">
        <Button size={size} onClick={e => { e.stopPropagation(); setDeciding({ item: i, decision: "approved" }); }} aria-label={`Approve ${i.data.employeeName}'s ${KIND_LABEL[i.kind].toLowerCase()} request`}>
          <Check aria-hidden className="h-4 w-4" /> Approve
        </Button>
        <Button size={size} variant="outline" className="border-rose-300 text-danger-700 hover:bg-danger-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950"
          onClick={e => { e.stopPropagation(); setDeciding({ item: i, decision: "rejected" }); }} aria-label={`Decline ${i.data.employeeName}'s ${KIND_LABEL[i.kind].toLowerCase()} request`}>
          <X aria-hidden className="h-4 w-4" /> Decline
        </Button>
      </div>
    );
  };

  if (!ready) return <div className="space-y-3" aria-busy="true" aria-label="Loading requests"><Skeleton className="h-10 w-full" /><Skeleton className="h-64 w-full" /></div>;

  return (
    <div className="space-y-4">
      <div className="-mx-1 overflow-x-auto px-1 pb-1 sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0">
        <div role="group" aria-label="Filter by status" className="flex min-w-max gap-2 sm:min-w-0 sm:flex-wrap">
          {STATUS_CHIPS.map(c => (
            <button key={c.key} type="button" aria-pressed={filters.status === c.key} onClick={() => set({ status: c.key })}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors duration-fast",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600",
                filters.status === c.key
                  ? "border-brand-700 bg-brand-50 text-brand-700 dark:border-brand-300 dark:bg-brand-950 dark:text-brand-300"
                  : "border-border bg-surface-card text-secondary hover:border-brand-600 hover:text-primary",
              )}>
              {c.label}<span className="tabular-nums text-primary">{counts.status[c.key]}</span>
            </button>
          ))}
        </div>
      </div>

      <Toolbar className="items-stretch sm:items-center">
        <ToolbarSearch value={filters.search} onChange={v => set({ search: v })} placeholder="Search name or reason" className="w-full sm:w-72" />
        <Select value={filters.kind} onValueChange={v => set({ kind: v as KindFilter })}>
          <SelectTrigger aria-label="Request type" className="h-9 w-full text-base sm:w-auto sm:min-w-[10rem] sm:text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>{KIND_OPTIONS.map(o => <SelectItem key={o.key} value={o.key}>{o.label} ({counts.kind[o.key]})</SelectItem>)}</SelectContent>
        </Select>
        {(filters.search || filters.kind !== "all") && <Button variant="ghost" size="sm" className="h-9" onClick={() => set({ search: "", kind: "all" })}>Clear filters</Button>}
        {canManage && <Button variant="link" size="sm" className="h-9 sm:ml-auto" onClick={() => setMonthEnd(true)}>Month end summary</Button>}
      </Toolbar>
      <Sheet open={monthEnd} onOpenChange={setMonthEnd}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-3xl">
          <SheetHeader className="text-left">
            <SheetTitle>Month end summary</SheetTitle>
            <SheetDescription>Unused excuse time and late / early deductions per person. Read-only: Finance applies unused time and closes payroll.</SheetDescription>
          </SheetHeader>
          <div className="mt-4">{monthEnd && <MonthEndSection readOnly />}</div>
        </SheetContent>
      </Sheet>

      {unmatched.length > 0 && (
        <details className="rounded-md border border-amber-200 bg-warning-50 px-3 py-2 text-sm text-warning-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <summary className="cursor-pointer font-medium">
            {unmatched.length} older request{unmatched.length === 1 ? "" : "s"} could not be matched to an employee
          </summary>
          <p className="mt-1">They are kept and still show under the name they were sent with. Check the name in HR › Employees.</p>
          <ul className="mt-1 list-disc pl-5">
            {unmatched.map(u => <li key={`${u.store}-${u.ref}`}>{u.employeeName || "No name"} · {u.store === "letters" ? "HR letter" : "Excuse"} ({u.reason})</li>)}
          </ul>
        </details>
      )}

      {done && (
        <p role="status" className={cn("flex items-center gap-2 rounded-md border px-3 py-2 text-sm",
          done.tone === "success" ? "border-emerald-200 bg-success-50 text-success-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300" : "border-rose-200 bg-danger-50 text-danger-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300")}>
          <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0" />{done.text}
          <button type="button" onClick={() => setDone(null)} className="ml-auto rounded px-1 text-xs font-semibold underline-offset-2 hover:underline">Dismiss</button>
        </p>
      )}

      {selectable.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface-card px-3 py-2 text-sm">
          <label className="flex items-center gap-2 font-medium text-primary">
            <Checkbox checked={allSelected ? true : selectedItems.length > 0 ? "indeterminate" : false} onCheckedChange={toggleAll} aria-label="Select every waiting request shown" />
            {selectedItems.length > 0 ? `${selectedItems.length} selected` : `Select all ${selectable.length} waiting`}
          </label>
          {selectedItems.length > 0 && (
            <>
              <Button size="sm" className="ml-auto" onClick={() => setBulk(selectedItems)}><Check aria-hidden className="h-4 w-4" /> Approve selected</Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
            </>
          )}
        </div>
      )}

      {shown.length === 0 ? (
        <EmptyState className="rounded-lg border border-border bg-surface-card"
          icon={filters.status === "pending" && !filters.search && filters.kind === "all" ? <ClipboardCheck className="h-8 w-8" aria-hidden /> : <SearchX className="h-8 w-8" aria-hidden />}
          title={filters.status === "pending" && !filters.search && filters.kind === "all" ? "Nothing is waiting for a decision" : "No requests match these filters"}
          description={filters.status === "pending" ? "New leave, excuse and letter requests appear here." : "Change the filters to see more."} />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-lg border border-border bg-surface-card shadow-sm lg:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <th className="w-10 px-4"><span className="sr-only">Select</span></th>
                  <SortableHead label="Type" col="type" sort={sort} onSort={k => setSort(s => toggleRequestSort(s, k))} />
                  <SortableHead label="Employee" col="employee" sort={sort} onSort={k => setSort(s => toggleRequestSort(s, k))} />
                  <SortableHead label="Request" col="date" sort={sort} onSort={k => setSort(s => toggleRequestSort(s, k))} />
                  <SortableHead label="Sent" col="submitted" sort={sort} onSort={k => setSort(s => toggleRequestSort(s, k))} />
                  <SortableHead label="Status" col="status" sort={sort} onSort={k => setSort(s => toggleRequestSort(s, k))} />
                  <th className="px-4 text-right text-xs font-semibold uppercase tracking-wide text-muted">Decision</th>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map(i => (
                  <TableRow key={itemKey(i)} className="cursor-pointer" onClick={() => setOpenKey(itemKey(i))} data-state={selected.has(itemKey(i)) ? "selected" : undefined}>
                    <TableCell onClick={e => e.stopPropagation()}>
                      {canDecide(i) && <Checkbox checked={selected.has(itemKey(i))} onCheckedChange={() => toggle(itemKey(i))} aria-label={`Select ${i.data.employeeName}'s ${KIND_LABEL[i.kind].toLowerCase()} request`} />}
                    </TableCell>
                    <TableCell><KindPill kind={i.kind} /></TableCell>
                    <TableCell className="font-semibold text-primary">{i.data.employeeName}</TableCell>
                    <TableCell>
                      <button type="button" onClick={e => { e.stopPropagation(); setOpenKey(itemKey(i)); }}
                        className="block max-w-[22rem] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
                        <span className="block truncate font-medium text-link hover:underline">{requestSummary(i)}</span>
                        <span className="block text-xs tabular-nums text-secondary">{requestWhen(i)}</span>
                      </button>
                      {i.data.decisionNote && <span className="mt-0.5 block max-w-[22rem] truncate text-xs text-muted">Note: {i.data.decisionNote}</span>}
                      {flagged.has(itemKey(i)) && <span className="mt-1 block">{overlapChip(i)}</span>}
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums text-secondary">{fmtDateGB(i.data.submittedAt)}</TableCell>
                    <TableCell><RequestStatusPill status={i.data.status} /></TableCell>
                    <TableCell className="text-right"><div className="flex justify-end">{actionsFor(i)}</div></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="space-y-2 lg:hidden">
            {shown.map(i => (
              <li key={itemKey(i)} className="flex gap-3 rounded-lg border border-border bg-surface-card p-3 shadow-sm">
                {canDecide(i) && <Checkbox className="mt-1" checked={selected.has(itemKey(i))} onCheckedChange={() => toggle(itemKey(i))} aria-label={`Select ${i.data.employeeName}'s ${KIND_LABEL[i.kind].toLowerCase()} request`} />}
                <div className="min-w-0 flex-1">
                <button type="button" onClick={() => setOpenKey(itemKey(i))} className="block w-full rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
                  <span className="flex flex-wrap items-center gap-1.5"><KindPill kind={i.kind} /><RequestStatusPill status={i.data.status} />{overlapChip(i)}</span>
                  <span className="mt-2 block font-semibold text-primary">{i.data.employeeName}</span>
                  <span className="mt-0.5 block text-sm text-secondary">{requestSummary(i)}</span>
                  <span className="mt-0.5 block text-xs tabular-nums text-muted">{requestWhen(i)} · sent {fmtDateGB(i.data.submittedAt)}</span>
                  {i.data.decisionNote && <span className="mt-1 block text-xs text-muted">Note: {i.data.decisionNote}</span>}
                </button>
                {i.data.status === "pending" && <div className="mt-3 border-t border-border pt-3">{actionsFor(i, "default")}</div>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <RequestDetailsSheet item={open} onOpenChange={o => { if (!o) setOpenKey(null); }} actions={open ? actionsFor(open, "default") : undefined}
        context={open ? <DecisionContext item={open} vacations={vacations} /> : undefined} />
      <BulkApproveDialog items={bulk} flagged={flagged} onOpenChange={o => { if (!o) setBulk(null); }} onConfirm={confirmBulk} />
      <DecisionDialog item={deciding?.item ?? null} decision={deciding?.decision ?? "approved"} onOpenChange={o => { if (!o) setDeciding(null); }} onConfirm={confirmDecision} />
    </div>
  );
}
