"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { loadRequests, onRequestsChanged, type VisitRequest } from "@/lib/requests-store";
import { useIdentity } from "@/components/identity-context";
import { hasPermission } from "@/lib/permissions-store";
import { todayISO } from "@/lib/format";
import { MEETING_WAITING_STATUSES, needsClosure, parseDateTime } from "@/lib/meetings";
import { DetailsDialog } from "@/components/meetings/details-dialog";
import { FormDialog } from "@/components/meetings/form-dialog";
import { AgendaList } from "@/components/meetings/agenda-list";
import { MeetingFilters, MeetingsEmpty, STATUS_FILTERS, type StatusFilter, type Tab } from "@/components/meetings/meeting-filters";
import { CancelMeetingDialog, RescheduleDialog } from "@/components/meetings/request-change-dialogs";
import { LocationRequiredOverlay } from "@/components/meetings/location-required-overlay";
import { geoSupported, useGeoPermission } from "@/components/meetings/location-hooks";
import { useLiveTracking } from "@/components/meetings/use-live-tracking";

// Team Performance and others open the meeting summary from here.
export { DetailsDialog };

/** The signed-in employee's own meetings only. Managers see everyone's in Client Lifecycle › All Meetings. */
export function MeetingsWorkspace() {
  const { employeeName: ME, employeeRole } = useIdentity();
  const canRequest = hasPermission(employeeRole, "submit_outside_meeting");
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [tab, setTab] = useState<Tab>("upcoming");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [detailsFor, setDetailsFor] = useState<VisitRequest | null>(null);
  const [reschedFor, setReschedFor] = useState<VisitRequest | null>(null);
  const [cancelFor, setCancelFor] = useState<VisitRequest | null>(null);
  const [showForm, setShowForm] = useState(false);
  const { gpsLost, hasLiveMeeting, handleStart, stopWatch } = useLiveTracking(visits);
  const permission = useGeoPermission();

  useEffect(() => {
    const refresh = () => setVisits(loadRequests().visits.filter(v => v.employeeName === ME));
    refresh();
    return onRequestsChanged(refresh);
  }, [ME]);

  // Keep the open dialog's meeting in sync with store updates (e.g. after closing it).
  useEffect(() => {
    if (!detailsFor) return;
    const fresh = visits.find(v => v.id === detailsFor.id);
    if (fresh && fresh !== detailsFor) setDetailsFor(fresh);
  }, [visits, detailsFor]);

  const { upcoming, pending, all, openClosures } = useMemo(() => {
    const today = todayISO();
    const sorted = [...visits].sort((a, b) => parseDateTime(a.date, a.time).getTime() - parseDateTime(b.date, b.time).getTime());
    return {
      upcoming: sorted.filter(v => v.status === "approved" && v.date >= today && !v.closed),
      pending: sorted.filter(v => MEETING_WAITING_STATUSES.has(v.status)),
      all: [...sorted].reverse(),
      openClosures: visits.filter(v => needsClosure(v)),
    };
  }, [visits]);

  const list = tab === "upcoming" ? upcoming
    : tab === "pending" ? pending
    : all.filter(STATUS_FILTERS.find(f => f.key === statusFilter)?.match ?? (() => true));

  const device = { permission, supported: geoSupported(), error: gpsLost };
  const actions = { onView: setDetailsFor, onStart: handleStart, onReschedule: setReschedFor, onCancel: setCancelFor };
  const newMeeting = canRequest ? () => setShowForm(true) : undefined;

  return (
    <div>
      {hasLiveMeeting && gpsLost && <LocationRequiredOverlay />}

      <PageHeader
        title="Meetings"
        description="Your client meetings by day. Start each one on time and close it with the outcome."
        actions={newMeeting ? <Button className="shrink-0 whitespace-nowrap" onClick={newMeeting}><Plus className="h-4 w-4" aria-hidden />New meeting</Button> : undefined}
      />

      {openClosures.length > 0 && (
        <div role="status" className="mb-6 flex flex-col gap-3 rounded-xl bg-warning-50 px-4 py-3 text-warning-700 dark:bg-amber-950 dark:text-amber-300 sm:flex-row sm:items-center">
          <AlertTriangle className="hidden h-5 w-5 shrink-0 sm:block" aria-hidden />
          <p className="flex-1 text-sm">
            <strong className="font-semibold">{openClosures.length} meeting{openClosures.length === 1 ? "" : "s"} still open.</strong>{" "}
            Add outcome notes to each before today&apos;s checkout.
          </p>
          <Button variant="outline" size="sm" className="h-10 border-current bg-transparent text-current hover:bg-white/40 sm:h-8 dark:hover:bg-black/20"
            onClick={() => { setTab("all"); setStatusFilter("needs_closure"); }}>
            Show open meetings
          </Button>
        </div>
      )}

      <MeetingFilters
        tab={tab}
        onTab={setTab}
        counts={{ upcoming: upcoming.length, pending: pending.length, all: all.length }}
        status={statusFilter}
        onStatus={setStatusFilter}
        all={all}
      />

      {list.length === 0
        ? <MeetingsEmpty tab={tab} onNew={newMeeting} />
        : <AgendaList visits={list} actions={actions} device={device} />}

      {detailsFor && <DetailsDialog visit={detailsFor} onClose={() => setDetailsFor(null)} onStopWatch={stopWatch} />}
      {reschedFor && <RescheduleDialog visit={reschedFor} onClose={() => setReschedFor(null)} />}
      {cancelFor && <CancelMeetingDialog visit={cancelFor} onClose={() => setCancelFor(null)} />}
      {showForm && canRequest && <FormDialog onClose={() => setShowForm(false)} />}
    </div>
  );
}
