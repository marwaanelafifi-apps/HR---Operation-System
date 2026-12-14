"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { expensePeriods, recentFulfilled } from "@/lib/finance-view";
import { fmtDateGB, fmtEGPFull } from "@/lib/format";
import { loadRequests, onSuppliesChanged, supplyExpenses, type OfficeSupplyRequest } from "@/lib/office-supplies-store";

/** Office supply spending per period, and the latest fulfilled requests with their cost. */
export function SuppliesExpenseSection() {
  const [requests, setRequests] = useState<OfficeSupplyRequest[] | null>(null);
  useEffect(() => {
    const load = () => setRequests(loadRequests());
    load();
    return onSuppliesChanged(load);
  }, []);

  const periods = expensePeriods();
  const recent = requests ? recentFulfilled(requests) : [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {requests === null && periods.map(p => <Skeleton key={p.key} className="h-24 w-full" />)}
        {requests !== null && periods.map(p => {
          const value = supplyExpenses(p.from, p.to);
          return <StatTile key={p.key} label={p.label} value={value > 0 ? fmtEGPFull(value) : "0 EGP"} sub={p.key === "today" ? "Fulfilled today" : "Fulfilled in this period"} />;
        })}
      </div>

      <Section title="Recently fulfilled" description="Done requests with their cost, newest first.">
        {requests && recent.length === 0 ? (
          <EmptyState icon={<Package className="h-5 w-5" />} title="No fulfilled requests with a cost yet"
            description="Costs are entered when a supply request is marked Done."
            action={<Button asChild variant="outline"><Link href="/office-supplies">Open Office Supplies</Link></Button>} />
        ) : (
          <>
            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fulfilled</TableHead>
                    <TableHead>Requested by</TableHead>
                    <TableHead>Items</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recent.map(r => (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap">{fmtDateGB(r.doneAt || r.updatedAt || r.createdAt)}</TableCell>
                      <TableCell className="font-medium text-primary"><bdi>{r.employeeName}</bdi></TableCell>
                      <TableCell className="text-secondary">{r.items.map(i => `${i.name} × ${i.quantity}`).join(", ")}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-primary">{fmtEGPFull(r.cost!)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="space-y-2 lg:hidden">
              {recent.map(r => (
                <li key={r.id} className="rounded-md border bg-surface-card px-3.5 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 font-medium text-primary"><bdi>{r.employeeName}</bdi></span>
                    <span className="shrink-0 font-semibold tabular-nums text-primary">{fmtEGPFull(r.cost!)}</span>
                  </div>
                  <p className="mt-0.5 text-pretty text-sm text-secondary">{r.items.map(i => `${i.name} × ${i.quantity}`).join(", ")}</p>
                  <p className="mt-0.5 text-xs text-muted">Fulfilled {fmtDateGB(r.doneAt || r.updatedAt || r.createdAt)}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>
    </div>
  );
}
