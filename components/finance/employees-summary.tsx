"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { SortableHead } from "@/components/ui/sortable-head";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { netDaysLabel, sortSummary, summaryTotals, type SummaryRow, type SummarySortKey } from "@/lib/attendance-view";
import { cn } from "@/lib/utils";

// Absent shows "—" for people with no stamp on this device this month: a missing check-in proves nothing.
const COLS: { key: SummarySortKey; label: string }[] = [
  { key: "name", label: "Employee" },
  { key: "present", label: "Present" },
  { key: "late", label: "Late" },
  { key: "absent", label: "Absent" },
  { key: "hours", label: "Hours" },
  { key: "deduction", label: "Deductions" },
  { key: "bonus", label: "Bonuses" },
  { key: "net", label: "Net" },
];

const minus = (n: number) => (n > 0 ? <span className="font-semibold text-danger-700 dark:text-rose-300">−{n}d</span> : <span className="text-muted">0</span>);
const plus = (n: number) => (n > 0 ? <span className="font-semibold text-success-700 dark:text-emerald-300">+{n}d</span> : <span className="text-muted">0</span>);
const net = (n: number) => <span className={cn("font-semibold", n > 0 ? "text-danger-700 dark:text-rose-300" : n < 0 ? "text-success-700 dark:text-emerald-300" : "text-muted")}>{netDaysLabel(n)}</span>;

/** Every employee for the month: sortable, with totals; choosing one shows their month above. */
export function EmployeesSummary({ rows, selectedId, onSelect }: { rows: SummaryRow[]; selectedId: string; onSelect: (id: string) => void }) {
  const [sort, setSort] = useState<{ key: SummarySortKey; dir: "asc" | "desc" }>({ key: "net", dir: "desc" });
  const sorted = sortSummary(rows, sort);
  const totals = summaryTotals(rows);
  const onSort = (key: SummarySortKey) => setSort(s => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" ? "asc" : "desc" }));

  return (
    <>
      <div className="hidden lg:block">
        <Table>
          <TableHeader>
            <TableRow>
              {COLS.map(c => <SortableHead key={c.key} label={c.label} col={c.key} sort={sort} onSort={onSort} className={c.key === "name" ? "" : "text-right"} />)}
              <TableHead><span className="sr-only">Show</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map(r => (
              <TableRow key={r.id} aria-current={r.id === selectedId ? "true" : undefined} className={r.id === selectedId ? "bg-brand-50 dark:bg-brand-900" : undefined}>
                <TableCell>
                  <span className="font-medium text-primary"><bdi>{r.name}</bdi></span>
                  <span className="block text-xs text-muted">{r.role}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{r.present}</TableCell>
                <TableCell className="text-right tabular-nums">{r.late}</TableCell>
                <TableCell className="text-right tabular-nums">{r.absent ?? <span className="text-muted" title="No check-ins on this device">—</span>}</TableCell>
                <TableCell className="text-right tabular-nums">{r.hours.toFixed(1)}</TableCell>
                <TableCell className="text-right tabular-nums">{minus(r.deduction)}</TableCell>
                <TableCell className="text-right tabular-nums">{plus(r.bonus)}</TableCell>
                <TableCell className="text-right tabular-nums">{net(r.net)}</TableCell>
                <TableCell className="text-right">
                  <button type="button" onClick={() => onSelect(r.id)}
                    className="inline-flex min-h-11 items-center rounded-sm px-2 text-sm font-semibold text-link hover:text-link-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
                    {r.id === selectedId ? "Shown" : "Show"}<span className="sr-only"> {r.name}&apos;s month</span>
                  </button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell className="font-semibold text-primary">Total · {rows.length} people</TableCell>
              <TableCell className="text-right tabular-nums">{totals.present}</TableCell>
              <TableCell className="text-right tabular-nums">{totals.late}</TableCell>
              <TableCell className="text-right tabular-nums">{totals.absent ?? <span className="text-muted" title="Unknown for people with no check-ins on this device">—</span>}</TableCell>
              <TableCell className="text-right tabular-nums">{totals.hours.toFixed(1)}</TableCell>
              <TableCell className="text-right tabular-nums">{minus(totals.deduction)}</TableCell>
              <TableCell className="text-right tabular-nums">{plus(totals.bonus)}</TableCell>
              <TableCell className="text-right tabular-nums">{net(totals.net)}</TableCell>
              <TableCell />
            </TableRow>
          </TableFooter>
        </Table>
      </div>

      <div className="space-y-3 lg:hidden">
        <Select value={`${sort.key}:${sort.dir}`} onValueChange={v => { const [key, dir] = v.split(":"); setSort({ key: key as SummarySortKey, dir: dir as "asc" | "desc" }); }}>
          <SelectTrigger aria-label="Sort employees" className="h-11 w-full sm:w-64"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="net:desc">Most deducted first</SelectItem>
            <SelectItem value="name:asc">Name A–Z</SelectItem>
            <SelectItem value="absent:desc">Most absences first</SelectItem>
            <SelectItem value="late:desc">Most late days first</SelectItem>
            <SelectItem value="bonus:desc">Most bonuses first</SelectItem>
          </SelectContent>
        </Select>
        <ul className="space-y-2">
          {sorted.map(r => (
            <li key={r.id}>
              <button type="button" onClick={() => onSelect(r.id)} aria-current={r.id === selectedId ? "true" : undefined}
                className={cn("flex w-full min-w-0 items-center gap-3 rounded-md border px-3.5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600",
                  r.id === selectedId ? "border-brand-700 bg-brand-50 dark:border-brand-300 dark:bg-brand-900" : "bg-surface-card")}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate font-medium text-primary"><bdi>{r.name}</bdi></span>
                    <span className="shrink-0 tabular-nums">{net(r.net)}</span>
                  </div>
                  <p className="mt-0.5 text-sm tabular-nums text-secondary">
                    {r.absent === null ? "No check-ins on this device" : `${r.present} present · ${r.late} late · ${r.absent} absent · ${r.hours.toFixed(1)} h`}
                  </p>
                  <p className="mt-0.5 text-sm tabular-nums">{minus(r.deduction)} <span className="text-muted">deductions</span> · {plus(r.bonus)} <span className="text-muted">bonuses</span></p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <p className="text-sm tabular-nums text-secondary">Total for {rows.length} people: {minus(totals.deduction)} · {plus(totals.bonus)} · net {net(totals.net)}</p>
      </div>
    </>
  );
}
