"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, MapPin, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { loadRequests, onRequestsChanged, type VisitRequest } from "@/lib/requests-store";
import { useIdentity } from "@/components/identity-context";
import { hasPermission } from "@/lib/permissions-store";
import { todayISO } from "@/lib/format";
import { needsClosure, parseDateTime } from "@/lib/meetings";
import { DetailsDialog } from "@/components/meetings/details-dialog";
import { FormDialog } from "@/components/meetings/form-dialog";
import { MeetingsTable } from "@/components/meetings/meetings-table";
import { EmptyState, Metric, TabButton, type StatusFilter, type Tab } from "@/components/meetings/meeting-filters";
import { useLiveTracking } from "@/components/meetings/use-live-tracking";

// Team Performance and others open the meeting summary from here.
export { DetailsDialog };

export function MeetingsWorkspace() {
  const { employeeName: ME, employeeRole } = useIdentity();
  const canRequest = hasPermission(employeeRole, "submit_outside_meeting");
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [tab, setTab] = useState<Tab>("upcoming");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [detailsFor, setDetailsFor] = useState<VisitRequest | null>(null);
  const [showForm, setShowForm] = useState(false);
  const { gpsLost, hasLiveMeeting, handleStart, stopWatch } = useLiveTracking(visits);

  useEffect(() => {
    const refresh = () => setVisits(loadRequests().visits.filter(v => v.employeeName === ME));
    refresh();
    return onRequestsChanged(refresh);
  }, [ME]);

  // Keep the modal's visit in sync with store updates (so after closing, UI updates)
  useEffect(() => {
    if (!detailsFor) return;
    const fresh = visits.find(v => v.id === detailsFor.id);
    if (fresh && fresh !== detailsFor) setDetailsFor(fresh);
  }, [visits, detailsFor]);

  const { upcoming, pending, all, counts, openClosures } = useMemo(() => {
    const today = todayISO();
    const sorted = [...visits].sort((a, b) => parseDateTime(a.date, a.time).getTime() - parseDateTime(b.date, b.time).getTime());
    // Upcoming = approved + today or future, not closed
    const upcoming = sorted.filter(v => v.status === "approved" && v.date >= today && !v.closed);
    const pending = sorted.filter(v => v.status === "pending");
    // All = every record, newest first
    const all = [...sorted].reverse();
    const openClosures = visits.filter(needsClosure);
    return { upcoming, pending, all, counts: { upcoming: upcoming.length, pending: pending.length, all: all.length }, openClosures };
  }, [visits]);

  const allFiltered = useMemo(() => {
    if (statusFilter === "all") return all;
    if (statusFilter === "needs_closure") return all.filter(v => needsClosure(v));
    if (statusFilter === "approved") return all.filter(v => v.status === "approved" && !needsClosure(v) && !v.closed);
    if (statusFilter === "closed") return all.filter(v => v.closed);
    if (statusFilter === "declined") return all.filter(v => v.status === "rejected");
    if (statusFilter === "pending") return all.filter(v => v.status === "pending");
    return all;
  }, [all, statusFilter]);

  const statusCounts = useMemo(() => ({
    needs_closure: all.filter(v => needsClosure(v)).length,
    approved: all.filter(v => v.status === "approved" && !needsClosure(v) && !v.closed).length,
    closed: all.filter(v => v.closed).length,
    declined: all.filter(v => v.status === "rejected").length,
    pending: all.filter(v => v.status === "pending").length,
  }), [all]);

  const list = tab === "upcoming" ? upcoming : tab === "pending" ? pending : allFiltered;

  return (
    <div className="pb-8">
      {/* GPS-lost blocking overlay — location must stay on during a live meeting */}
      {hasLiveMeeting && gpsLost && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm">
          <div className="max-w-md rounded-3xl border-2 border-rose-500 bg-white p-7 text-center shadow-2xl dark:bg-slate-900">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-rose-100 dark:bg-rose-950/40">
              <MapPin className="h-8 w-8 text-rose-600" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-rose-700 dark:text-rose-400">Location required</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
              Your location sharing is <strong>turned off</strong>, but you have a meeting in progress.
              You must keep location on until you close the meeting. Re-enable GPS / location permission
              now — tracking resumes automatically.
            </p>
            <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
              Turning off location during a meeting is logged and may lead to a deduction.
            </p>
          </div>
        </div>
      )}

      {/* Header */}
      <PageHeader
        title="Meetings"
        description="Submit client meeting requests, track approvals, and close every meeting with its outcome."
        actions={canRequest ? (
          <Button onClick={() => setShowForm(true)}>
            <Plus className="h-4 w-4" />New Client Meeting
          </Button>
        ) : undefined}
      />

      {/* Closure reminder */}
      {openClosures.length > 0 && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 dark:border-amber-900/60 dark:bg-amber-950/20">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              {openClosures.length} meeting{openClosures.length === 1 ? "" : "s"} waiting to be closed
            </p>
            <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
              You must add outcome notes for every past meeting <strong>before today&apos;s checkout</strong>. Open each one below to close it.
            </p>
          </div>
        </div>
      )}

      {/* Stats */}
      <section className="mb-6 grid gap-3 sm:grid-cols-3">
        <Metric label="Upcoming" value={String(counts.upcoming)} detail="Today &amp; future — ready to go" tone="emerald" />
        <Metric label="Awaiting approval" value={String(counts.pending)} detail={counts.pending === 0 ? "Nothing to review" : "CEO / GM to approve"} tone="amber" />
        <Metric label="All meetings" value={String(counts.all)} detail="Full history with filters" tone="slate" />
      </section>

      {/* Tabs */}
      <div role="tablist" aria-label="Filter meetings" className="mb-4 flex w-full gap-1 overflow-x-auto rounded-2xl border border-border bg-surface-card p-1 sm:w-fit">
        <TabButton label="Upcoming" count={counts.upcoming} active={tab === "upcoming"} onClick={() => setTab("upcoming")} />
        <TabButton label="Pending" count={counts.pending} active={tab === "pending"} onClick={() => setTab("pending")} />
        <TabButton label="All" count={counts.all} active={tab === "all"} onClick={() => setTab("all")} />
      </div>

      {/* Status filter chips — only shown on All tab */}
      {tab === "all" && (
        <div className="mb-4 flex flex-wrap gap-2">
          {([
            ["all", "All", counts.all, "slate"],
            ["needs_closure", "Needs Closure", statusCounts.needs_closure, "amber"],
            ["approved", "Approved", statusCounts.approved, "emerald"],
            ["closed", "Closed", statusCounts.closed, "info"],
            ["declined", "Declined", statusCounts.declined, "danger"],
            ["pending", "Pending", statusCounts.pending, "warning"],
          ] as [StatusFilter, string, number, string][]).map(([key, label, cnt]) => (
            <button
              key={key}
              onClick={() => setStatusFilter(key)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${statusFilter === key ? "border-brand-700 bg-brand-700 text-white" : "border-brand-100 bg-white text-slate-600 hover:border-brand-700 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"}`}
            >
              {label}
              <span className={`rounded-full px-1.5 text-[10px] font-bold ${statusFilter === key ? "bg-white/20" : "bg-brand-50 text-brand-700 dark:bg-slate-800 dark:text-brand-300"}`}>{cnt}</span>
            </button>
          ))}
        </div>
      )}

      {/* Table view */}
      {list.length === 0 ? (
        <EmptyState tab={tab} onNew={canRequest ? () => setShowForm(true) : undefined} />
      ) : (
        <MeetingsTable list={list} onView={setDetailsFor} onStart={handleStart} />
      )}

      {detailsFor && <DetailsDialog visit={detailsFor} onClose={() => setDetailsFor(null)} onStopWatch={stopWatch} />}
      {showForm && canRequest && <FormDialog onClose={() => setShowForm(false)} />}
    </div>
  );
}
