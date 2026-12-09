"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Inbox, Plus, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { StatusPill } from "@/components/ui/status-pill";
import { Textarea } from "@/components/ui/textarea";
import { Toolbar, ToolbarFilter, ToolbarSearch } from "@/components/ui/toolbar";
import { useIdentity } from "@/components/identity-context";
import { RequestCard } from "@/components/crm/request-card";
import { SalespersonFilter } from "@/components/crm/salesperson-filter";
import { RequestDetailsSheet } from "@/components/crm/request-details-sheet";
import { RequestsSkeleton, RequestsTable } from "@/components/crm/requests-table";
import { canAccessRoute } from "@/lib/access";
import { addCRMRequest, loadCRMRequests, onCRMChanged, LEAD_SOURCE_GROUPS, type CRMRequest } from "@/lib/crm-store";
import { loadCRMTaskConfig } from "@/lib/crm-task-config";
import { getSalesEmployees } from "@/lib/deals-store";
import { friendlyDate, fmtWeekdayDate, todayISO } from "@/lib/format";
import {
  DEFAULT_REQUEST_SORT, REQUEST_STATUSES, dayCountOf, dayTargetStatus, filterRequests, groupByDate, isFiltered,
  nextSort, peopleOnTarget, requestTargetStatus, requestsPerDay, sortRequests, visibleRequests,
  type RequestSort, type RequestTargetStatus,
} from "@/lib/client-requests";
import { cn } from "@/lib/utils";

// ── New request form (inside the Dialog) ─────────────────────────────────────

type FormState = { clientName: string; clientNumber: string; leadSource: string; budget: string; feedback: string };
const EMPTY_FORM: FormState = { clientName: "", clientNumber: "", leadSource: "", budget: "", feedback: "" };
const FIELD_LABELS: Record<keyof FormState, string> = {
  clientName: "Client name", clientNumber: "Client number", leadSource: "Lead source", budget: "Budget", feedback: "Feedback / notes",
};
/** 16 px below 640 px so iOS does not zoom into the field. */
const FIELD_TEXT = "text-base sm:text-sm";

function RequestForm({ date, onClose }: { date: string; onClose: () => void }) {
  const { employeeId, employeeName } = useIdentity();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [tried, setTried] = useState(false);
  const [submitted, setSubmitted] = useState<string | null>(null);

  const set = (k: keyof FormState, v: string) => setForm(p => ({ ...p, [k]: v }));
  const missing = (Object.keys(form) as (keyof FormState)[]).filter(k => !form[k].trim());
  const err = (k: keyof FormState) => (tried && missing.includes(k) ? `Enter the ${FIELD_LABELS[k].toLowerCase()}` : undefined);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (missing.length) return;
    addCRMRequest({ employeeId, employeeName, date, ...form });
    setSubmitted(form.clientName);
  }

  if (submitted) {
    return (
      <div className="py-4 text-center" role="status">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-success-50 text-success-700 dark:bg-emerald-950 dark:text-emerald-300">
          <Check className="h-6 w-6" aria-hidden />
        </div>
        <p className="text-base font-semibold text-primary">Request logged</p>
        <p className="mt-1 text-sm text-secondary">{submitted} is in today&apos;s list. Demo only: saved in this browser.</p>
        <div className="mt-5 flex justify-center gap-3">
          <Button variant="outline" onClick={onClose}>Done</Button>
          <Button onClick={() => { setForm(EMPTY_FORM); setTried(false); setSubmitted(null); }}>
            <Plus className="h-4 w-4" aria-hidden /> Log another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Client name" htmlFor="rq-name" required error={err("clientName")}>
          <Input id="rq-name" autoFocus value={form.clientName} onChange={e => set("clientName", e.target.value)}
            placeholder="Full name" autoComplete="off" aria-invalid={!!err("clientName")} className={FIELD_TEXT} />
        </FormField>
        <FormField label="Client number" htmlFor="rq-number" required error={err("clientNumber")}>
          <Input id="rq-number" type="tel" inputMode="tel" value={form.clientNumber}
            onChange={e => set("clientNumber", e.target.value.replace(/[^0-9+\-\s()]/g, ""))}
            placeholder="010 1234 5678" aria-invalid={!!err("clientNumber")} className={cn(FIELD_TEXT, "tabular-nums")} />
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Lead source" htmlFor="rq-source" required error={err("leadSource")}>
          <Select value={form.leadSource} onValueChange={v => set("leadSource", v)}>
            <SelectTrigger id="rq-source" aria-invalid={!!err("leadSource")} className={FIELD_TEXT}>
              <SelectValue placeholder="Select a source" />
            </SelectTrigger>
            <SelectContent>
              {LEAD_SOURCE_GROUPS.map(g => (
                <SelectGroup key={g.label}>
                  <SelectLabel>{g.label}</SelectLabel>
                  {g.options.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Budget" htmlFor="rq-budget" required error={err("budget")}>
          <Input id="rq-budget" value={form.budget} onChange={e => set("budget", e.target.value)}
            placeholder="e.g. 2.5M EGP" aria-invalid={!!err("budget")} className={FIELD_TEXT} />
        </FormField>
      </div>
      <FormField label="Feedback / notes" htmlFor="rq-feedback" required error={err("feedback")}>
        <Textarea id="rq-feedback" rows={4} value={form.feedback} onChange={e => set("feedback", e.target.value)} dir="auto"
          placeholder="What the client wants, what you agreed, next step" aria-invalid={!!err("feedback")} className={cn(FIELD_TEXT, "resize-none")} />
      </FormField>
      {tried && missing.length > 0 && (
        <p className="sr-only" role="alert">
          Still missing: {missing.map(k => FIELD_LABELS[k].toLowerCase()).join(", ")}.
        </p>
      )}
      <div className="flex justify-end gap-3 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit"><Check className="h-4 w-4" aria-hidden /> Log request</Button>
      </div>
    </form>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

const MY_REQUESTS_OPTION = [{ value: "me", label: "My requests" }];
const STATUS_OPTIONS = [{ value: "all", label: "All statuses" }, ...REQUEST_STATUSES.map(s => ({ value: s, label: s }))];

/** Sort choices for the cards (the table sorts by its column headers). */
const CARD_SORTS: { value: string; label: string; sort: RequestSort }[] = [
  { value: "date-desc",   label: "Newest first",        sort: { key: "date", dir: "desc" } },
  { value: "date-asc",    label: "Oldest first",        sort: { key: "date", dir: "asc" } },
  { value: "client-asc",  label: "Client A–Z",          sort: { key: "client", dir: "asc" } },
  { value: "budget-desc", label: "Budget, high to low", sort: { key: "budget", dir: "desc" } },
  { value: "status-asc",  label: "Missed target first", sort: { key: "status", dir: "asc" } },
];

/**
 * CRM › Client Requests. Everyone logs and reviews their own requests against the daily target
 * (requests per person per day). Managers (who can open Team Pipeline) can also pick a
 * salesperson or the whole team; their own requests stay the default view.
 */
export function CRMRequestsWorkspace() {
  const identity = useIdentity();
  const me = identity.employeeId;
  const canSeeTeam = canAccessRoute("/client-lifecycle", identity.employeeRole);

  const [today] = useState(todayISO);
  const [all, setAll] = useState<CRMRequest[]>([]);
  const [target, setTarget] = useState(3);
  const [loaded, setLoaded] = useState(false);
  const [salesPeople] = useState(getSalesEmployees);

  const [q, setQ] = useState("");
  const [status, setStatus] = useState<RequestTargetStatus | "all">("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [agent, setAgent] = useState("me"); // "me" | "all" | employee id (managers only)
  const [sort, setSort] = useState<RequestSort>(DEFAULT_REQUEST_SORT);
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<CRMRequest | null>(null);

  useEffect(() => {
    function refresh() {
      setAll(loadCRMRequests());
      setTarget(loadCRMTaskConfig().requestsTarget);
      setLoaded(true);
    }
    refresh();
    return onCRMChanged(refresh);
  }, []);

  // Switching identity (demo switcher) goes back to that person's own requests.
  useEffect(() => { setAgent("me"); }, [me]);

  const scope = useMemo(() => visibleRequests(all, me, canSeeTeam), [all, me, canSeeTeam]);
  const perDay = useMemo(() => requestsPerDay(scope), [scope]);
  const statusOf = (r: CRMRequest) => requestTargetStatus(r, perDay, target, today);

  const agentId = !canSeeTeam || agent === "me" ? me : agent;
  const filter = { q, status, from, to, agentId };
  const rows = sortRequests(filterRequests(scope, filter, statusOf), sort, statusOf);
  const personRows = agentId === "all" ? scope : scope.filter(r => r.employeeId === agentId);
  const filtered = isFiltered(filter, me);
  const toolbarFiltered = q.trim() !== "" || status !== "all" || from !== "" || to !== "";

  function clearFilters() {
    setQ(""); setStatus("all"); setFrom(""); setTo(""); setAgent("me");
  }

  // Today against the target, for the person in view (or the team).
  const personName = agentId === me ? "You" : salesPeople.find(p => p.id === agentId)?.name ?? "This salesperson";
  const todayCount = personRows.filter(r => r.date === today).length;
  const todayStatus = dayTargetStatus(todayCount, target, today, today);
  const pct = Math.min(100, Math.round((todayCount / Math.max(1, target)) * 100));
  const teamOnTarget = peopleOnTarget(scope, salesPeople.map(p => p.id), target, today);

  const otherSalesPeople = salesPeople.filter(p => p.id !== me);
  const cardSort = CARD_SORTS.find(o => o.sort.key === sort.key && o.sort.dir === sort.dir)?.value ?? "date-desc";
  const showAgent = agentId === "all";

  const newButton = <Button onClick={() => setShowForm(true)} className="whitespace-nowrap"><Plus className="h-4 w-4" aria-hidden /> New request</Button>;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Client Requests"
        description={canSeeTeam
          ? "Client requests against the daily target. Yours by default; pick a salesperson or the whole team."
          : `Your client requests. Target: ${target} a day.`}
        actions={newButton}
      />

      {/* Today */}
      {!loaded ? (
        <div className="grid gap-4 sm:grid-cols-3" aria-hidden><Skeleton className="h-36 rounded-xl sm:col-span-2" /><Skeleton className="hidden h-36 rounded-xl sm:block" /></div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <section aria-labelledby="today-heading" className="rounded-xl border border-border bg-surface-card p-5 sm:col-span-2">
            {agentId === "all" ? (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id="today-heading" className="text-sm font-semibold text-primary">Team today · {fmtWeekdayDate(today)}</h2>
                  <span className="text-sm tabular-nums text-secondary">{todayCount} request{todayCount !== 1 ? "s" : ""}</span>
                </div>
                <p className="mt-2 text-3xl font-semibold tabular-nums text-primary">
                  {teamOnTarget}<span className="text-lg font-normal text-muted"> of {salesPeople.length}</span>
                </p>
                <p className="mt-1 text-sm text-secondary">salespeople reached {target} requests today</p>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="today-heading" className="text-sm font-semibold text-primary">
                    {agentId === me ? "Today" : `${personName} today`} · {fmtWeekdayDate(today)}
                  </h2>
                  <StatusPill status={todayCount === 0 ? "Not started" : todayStatus} tone={todayCount === 0 ? "neutral" : undefined} />
                </div>
                <p className="mt-2 text-3xl font-semibold tabular-nums text-primary">
                  {todayCount}<span className="text-lg font-normal text-muted"> / {target}</span>
                </p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-brand-50 dark:bg-slate-700"
                  role="progressbar" aria-label="Requests today against the daily target" aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(todayCount, target)}>
                  <div className={cn("h-full rounded-full transition-[width] duration-slow", todayCount >= target ? "bg-success-500" : "bg-brand-700 dark:bg-brand-400")} style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-2 text-sm text-secondary">
                  {todayCount >= target ? "Daily target reached." : `${target - todayCount} more to reach the daily target.`}
                </p>
              </>
            )}
          </section>
          {/* Below 640 px the toolbar count is enough; the tile would push the list off screen. */}
          <StatTile label={agentId === "all" ? "Team requests, all time" : "Requests, all time"} value={<span className="tabular-nums">{personRows.length}</span>}
            sub={`${new Set(personRows.map(r => r.date)).size} days logged`} className="hidden sm:block" />
        </div>
      )}

      {/* Toolbar */}
      <Toolbar>
        <ToolbarSearch value={q} onChange={setQ} placeholder="Search client, phone, notes…" ariaLabel="Search requests" className="w-full sm:w-64" />
        <ToolbarFilter ariaLabel="Daily target status" value={status} onChange={v => setStatus(v as RequestTargetStatus | "all")} options={STATUS_OPTIONS} />
        {canSeeTeam && <SalespersonFilter value={agent} onChange={setAgent} people={otherSalesPeople} leading={MY_REQUESTS_OPTION} />}
        <div className="flex items-center gap-2" role="group" aria-label="Date range">
          <DatePicker value={from} onChange={setFrom} max={to || undefined} placeholder="From" ariaLabel="From date" className="w-[9.5rem]" />
          <span className="text-sm text-muted" aria-hidden>–</span>
          <DatePicker value={to} onChange={setTo} min={from || undefined} placeholder="To" ariaLabel="To date" className="w-[9.5rem]" />
        </div>
        <ToolbarFilter ariaLabel="Sort" value={cardSort} onChange={v => setSort(CARD_SORTS.find(o => o.value === v)?.sort ?? DEFAULT_REQUEST_SORT)}
          options={CARD_SORTS.map(o => ({ value: o.value, label: o.label }))} className="lg:hidden" />
        {filtered && <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>}
        {loaded && <span className="ml-auto text-sm tabular-nums text-muted" aria-live="polite">{rows.length} request{rows.length !== 1 ? "s" : ""}</span>}
      </Toolbar>

      {/* List */}
      {!loaded ? <RequestsSkeleton /> : rows.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface-card">
          {toolbarFiltered ? (
            <EmptyState icon={<SearchX className="h-6 w-6" aria-hidden />} title="No requests match these filters"
              description="Try another search, status or date range."
              action={<Button size="sm" variant="outline" onClick={clearFilters}>Clear filters</Button>} />
          ) : agentId === me ? (
            <EmptyState icon={<Inbox className="h-6 w-6" aria-hidden />} title="No client requests yet"
              description={`Log each client you speak to. The target is ${target} a day.`} action={newButton} />
          ) : (
            <EmptyState icon={<Inbox className="h-6 w-6" aria-hidden />}
              title={agentId === "all" ? "No requests from the team yet" : `No requests from ${personName} yet`}
              description="Requests appear here as soon as they are logged."
              action={<Button size="sm" variant="outline" onClick={() => setAgent("me")}>Show my requests</Button>} />
          )}
        </div>
      ) : (
        <>
          <div className="hidden lg:block">
            <RequestsTable rows={rows} sort={sort} onSort={k => setSort(s => nextSort(s, k))} statusOf={statusOf}
              onOpen={setSelected} showAgent={showAgent} />
          </div>

          {/* Cards below 1024 px; grouped by day when sorted by date */}
          <div className="lg:hidden">
            {sort.key === "date" ? (
              <div className="space-y-6">
                {groupByDate(rows).map(g => (
                  <section key={g.date} aria-labelledby={`day-${g.date}`}>
                    <div className="mb-2 flex items-center gap-3">
                      <h2 id={`day-${g.date}`} className="text-sm font-semibold text-primary">{friendlyDate(g.date)}</h2>
                      <div className="flex-1 border-t border-border" />
                      <span className="text-sm tabular-nums text-muted">
                        {showAgent ? `${g.items.length} request${g.items.length !== 1 ? "s" : ""}` : `${dayCountOf(g.items[0], perDay)} / ${target}`}
                      </span>
                    </div>
                    <div className="space-y-3">
                      {g.items.map(r => (
                        <RequestCard key={r.id} req={r} status={statusOf(r)} onOpen={setSelected}
                          meta={showAgent ? r.employeeName : undefined} />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {rows.map(r => (
                  <RequestCard key={r.id} req={r} status={statusOf(r)} onOpen={setSelected}
                    meta={showAgent ? `${r.employeeName} · ${fmtWeekdayDate(r.date)}` : fmtWeekdayDate(r.date)} />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <RequestDetailsSheet req={selected} onClose={() => setSelected(null)}
        status={selected ? statusOf(selected) : undefined}
        dayCount={selected ? dayCountOf(selected, perDay) : undefined}
        target={target} />

      <Dialog open={showForm} onOpenChange={open => { if (!open) setShowForm(false); }}>
        <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New client request</DialogTitle>
            <DialogDescription>Logged for today, {fmtWeekdayDate(today)}. All fields are required.</DialogDescription>
          </DialogHeader>
          {showForm && <RequestForm date={today} onClose={() => setShowForm(false)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
