"use client";

import { useEffect, useState } from "react";
import { Activity, Clock, Download, Shield, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Toolbar, ToolbarFilter, ToolbarSearch } from "@/components/ui/toolbar";
import { loadAuditLog, type AuditCategory, type AuditEntry } from "@/lib/audit-log";
import { AUDIT_CATEGORY_LABEL, auditCsv, auditStats, auditTone, auditWhen } from "@/lib/audit-view";
import { CATEGORY_PILL } from "@/lib/category-palette";
import { downloadCsv } from "@/lib/csv";
import { todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

const PILL: Record<AuditCategory, string> = {
  auth: CATEGORY_PILL.slate, hr: CATEGORY_PILL.green, recruitment: CATEGORY_PILL.orange, admin: CATEGORY_PILL.blue,
  crm: CATEGORY_PILL.amber, leads: CATEGORY_PILL.cyan, documents: CATEGORY_PILL.teal, payroll: CATEGORY_PILL.rose,
};
const TONE = { danger: "text-danger-700 dark:text-rose-300", success: "text-success-700 dark:text-emerald-300", neutral: "text-primary" };
const PAGE = 100;

/** Everything logged in this browser: sign-ins, HR decisions, recruitment and Settings changes. */
export function AuditTrailTab() {
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [category, setCategory] = useState<AuditCategory | "all">("all");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    setEntries(loadAuditLog({ category: category === "all" ? undefined : category, search: q.trim() || undefined, from: from || undefined, to: to || undefined }));
    setLimit(PAGE);
  }, [category, q, from, to]);

  if (!entries) return <Skeleton className="h-96 w-full" aria-label="Loading audit trail" />;

  const stats = auditStats(entries);
  const filtered = category !== "all" || q !== "" || from !== "" || to !== "";
  const clear = () => { setCategory("all"); setQ(""); setFrom(""); setTo(""); };
  const shown = entries.slice(0, limit);

  return (
    <div className="space-y-6">
      {(entries.length > 0 || filtered) && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={filtered ? "Matching events" : "All events"} value={stats.total} icon={<Activity className="h-4 w-4" aria-hidden />} />
        <StatTile label="Recent" sub="Last 24 hours" value={stats.today} icon={<Clock className="h-4 w-4" aria-hidden />} tone="info" />
        <StatTile label="Failed sign-ins" sub="Last 7 days" value={stats.failedLogins7d} icon={<Shield className="h-4 w-4" aria-hidden />} tone={stats.failedLogins7d > 0 ? "danger" : "default"} />
        <StatTile label="HR decisions" value={stats.hrDecisions} icon={<Users className="h-4 w-4" aria-hidden />} tone="success" />
      </div>}

      <Section
        title="Events"
        description="Newest first. Saved in this browser only."
        actions={<Button variant="outline" size="sm" className="shrink-0 whitespace-nowrap" disabled={entries.length === 0} onClick={() => downloadCsv(`audit-log-${todayISO()}.csv`, auditCsv(entries))}><Download className="h-4 w-4" aria-hidden /> Export CSV</Button>}
      >
        <Toolbar className="mb-4">
          <ToolbarSearch value={q} onChange={setQ} placeholder="Search actor or subject…" ariaLabel="Search events" className="w-full sm:w-64" />
          <ToolbarFilter value={category} onChange={v => setCategory(v as AuditCategory | "all")} ariaLabel="Category"
            options={[{ value: "all", label: "All categories" }, ...(Object.keys(AUDIT_CATEGORY_LABEL) as AuditCategory[]).map(c => ({ value: c, label: AUDIT_CATEGORY_LABEL[c] }))]} />
          <DatePicker value={from} onChange={setFrom} max={to || todayISO()} ariaLabel="From date" placeholder="From" className="w-full sm:w-40" />
          <DatePicker value={to} onChange={setTo} min={from || undefined} max={todayISO()} ariaLabel="To date" placeholder="To" className="w-full sm:w-40" />
          {filtered && <Button variant="ghost" size="sm" onClick={clear}>Clear filters</Button>}
          <p className="ml-auto text-sm text-muted" aria-live="polite">{entries.length} event{entries.length === 1 ? "" : "s"}</p>
        </Toolbar>

        {entries.length === 0 ? (
          filtered
            ? <EmptyState icon={<Activity className="h-8 w-8" aria-hidden />} title="No events match" description="Try another search, category or date range." action={<Button variant="outline" size="sm" onClick={clear}>Clear filters</Button>} />
            : <EmptyState icon={<Activity className="h-8 w-8" aria-hidden />} title="No events yet" description="Events appear as people sign in, HR decides requests and Settings change." />
        ) : (
          <>
            <div className="hidden lg:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-44">Time</TableHead>
                    <TableHead className="w-32">Category</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Subject and details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map(e => (
                    <TableRow key={e.id}>
                      <TableCell className="whitespace-nowrap text-secondary">{auditWhen(e.at)}</TableCell>
                      <TableCell><CategoryPill c={e.category} /></TableCell>
                      <TableCell className={cn("font-medium", TONE[auditTone(e.action)])}><bdi>{e.description}</bdi></TableCell>
                      <TableCell className="text-secondary">{e.actorName ?? "—"}</TableCell>
                      <TableCell>
                        {e.subjectName && <span className="block text-primary">{e.subjectName}</span>}
                        {e.details && <span className="block text-xs text-muted">{e.details}</span>}
                        {!e.subjectName && !e.details && <span className="text-muted">—</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="-mx-4 divide-y divide-border border-y border-border last:-mb-4 last:border-b-0 lg:hidden">
              {shown.map(e => (
                <li key={e.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <CategoryPill c={e.category} />
                    <span className="text-xs text-muted">{auditWhen(e.at)}</span>
                  </div>
                  <p className={cn("mt-1.5 text-sm font-medium", TONE[auditTone(e.action)])}><bdi>{e.description}</bdi></p>
                  <p className="mt-0.5 text-xs text-secondary">
                    {[e.actorName && `By ${e.actorName}`, e.subjectName, e.details].filter(Boolean).join(" · ") || "—"}
                  </p>
                </li>
              ))}
            </ul>
            {entries.length > limit && (
              <div className="mt-3 text-center">
                <Button variant="outline" size="sm" onClick={() => setLimit(l => l + PAGE)}>Show {Math.min(PAGE, entries.length - limit)} more ({entries.length - limit} left)</Button>
              </div>
            )}
          </>
        )}
      </Section>
    </div>
  );
}

function CategoryPill({ c }: { c: AuditCategory }) {
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", PILL[c] ?? CATEGORY_PILL.slate)}>{AUDIT_CATEGORY_LABEL[c] ?? c}</span>;
}
