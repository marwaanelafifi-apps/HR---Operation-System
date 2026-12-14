"use client";

import { useEffect, useMemo, useState } from "react";
import { Bell, BellOff, CalendarClock, CalendarPlus, Info, RotateCcw, Trash2 } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { postAnnouncement, deleteAnnouncement, loadAnnouncements } from "@/lib/announcements-store";
import { CATEGORY_PILL } from "@/lib/category-palette";
import { fmtLongDate, fmtWeekdayDateYear } from "@/lib/format";
import {
  HOLIDAY_KIND_HUE, HOLIDAY_KIND_LABEL, HOLIDAY_NOTICE_ROLES, defaultHolidayYear, holidayRows, holidayYears, noticesDue, whenLabel,
  type HolidayRow,
} from "@/lib/holidays-view";
import {
  addHoliday, canShiftToThursday, deleteHolidayNotice, loadHolidayNotices, loadWorkSchedule, nextThursdayFrom, removeHoliday,
  resetHolidays, sendHolidayNotice, shiftHolidayToDate, type HolidayNotice, type PublicHoliday,
} from "@/lib/work-schedule";
import { cn } from "@/lib/utils";
import { AddHolidayDialog, MoveHolidayDialog } from "./holidays-dialogs";

function KindPill({ kind }: { kind: PublicHoliday["kind"] }) {
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", CATEGORY_PILL[HOLIDAY_KIND_HUE[kind]])}>{HOLIDAY_KIND_LABEL[kind]}</span>;
}

/**
 * HR › Holidays. Every change saves at once (add, move, remove, notices), and every one that
 * removes something asks first. Past holidays stay listed but offer no actions besides remove.
 */
export function HolidaysTab() {
  const identity = useIdentity();
  const canNotify = HOLIDAY_NOTICE_ROLES.includes(identity.employeeRole);
  const [holidays, setHolidays] = useState<PublicHoliday[] | null>(null);
  const [notices, setNotices] = useState<HolidayNotice[]>([]);
  const [year, setYear] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<{ holiday: PublicHoliday; newDate: string } | null>(null);
  const [notifying, setNotifying] = useState<PublicHoliday | null>(null);
  const [revoking, setRevoking] = useState<PublicHoliday | null>(null);
  const [removing, setRemoving] = useState<HolidayRow | null>(null);
  const [resetting, setResetting] = useState(false);

  const refresh = () => { setHolidays(loadWorkSchedule().holidays); setNotices(loadHolidayNotices()); };
  useEffect(() => { setHolidays(loadWorkSchedule().holidays); setNotices(loadHolidayNotices()); }, []);

  const years = useMemo(() => holidayYears(holidays ?? []), [holidays]);
  const activeYear = year && years.includes(year) ? year : defaultHolidayYear(holidays ?? []);
  const rows = useMemo(() => holidayRows(holidays ?? [], notices, activeYear), [holidays, notices, activeYear]);
  const due = canNotify ? noticesDue(holidays ?? [], notices) : [];

  function sendNotice(h: PublicHoliday) {
    sendHolidayNotice({ holidayDate: h.date, holidayName: h.name, sentAt: new Date().toISOString(), sentById: identity.employeeId, sentByName: identity.employeeName });
    // Posted as a real announcement so it shows on Home.
    postAnnouncement({
      title: `Holiday: ${h.name}`, body: `${fmtLongDate(h.date)} is a public holiday. No attendance deductions apply.`,
      priority: "normal", pinned: false, postedBy: identity.employeeName, postedById: identity.employeeId, audience: "all", targetIds: [],
    });
    refresh();
  }

  /** Removes this day's notice and its announcement only (multi-day Eids share a name, so match the date too). */
  function revokeNotice(h: PublicHoliday) {
    deleteHolidayNotice(h.date);
    loadAnnouncements().filter(a => a.title === `Holiday: ${h.name}` && a.body.startsWith(fmtLongDate(h.date))).forEach(a => deleteAnnouncement(a.id));
    refresh();
  }

  function remove(row: HolidayRow) {
    if (row.notice) revokeNotice(row.holiday);
    removeHoliday(row.holiday.date);
    refresh();
  }

  function move(h: PublicHoliday, newDate: string) {
    // A notice sent for the old date would announce the wrong day: revoke it (send a new one afterwards).
    if (notices.some(n => n.holidayDate === h.date)) revokeNotice(h);
    shiftHolidayToDate(h, newDate);
    setYear(newDate.slice(0, 4));
    refresh();
  }

  const openMove = (h: PublicHoliday) => setMoving({ holiday: h, newDate: canShiftToThursday(h) ? nextThursdayFrom(h.date) : "" });

  const rowActions = (r: HolidayRow) => (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {!r.past && (
        <Button variant="outline" size="sm" onClick={() => openMove(r.holiday)} aria-label={`Move ${r.holiday.name} to another date`}>
          <CalendarClock aria-hidden className="h-4 w-4" /> Move
        </Button>
      )}
      {!r.past && canNotify && (r.notice
        ? <Button variant="outline" size="sm" onClick={() => setRevoking(r.holiday)} aria-label={`Revoke the notice for ${r.holiday.name}`}><BellOff aria-hidden className="h-4 w-4" /> Revoke notice</Button>
        : <Button variant="outline" size="sm" onClick={() => setNotifying(r.holiday)} aria-label={`Send a notice for ${r.holiday.name}`}><Bell aria-hidden className="h-4 w-4" /> Send notice</Button>)}
      <Button variant="ghost" size="icon" className="h-9 w-9 text-danger-700 hover:bg-danger-50 dark:text-rose-300 dark:hover:bg-rose-950"
        onClick={() => setRemoving(r)} aria-label={`Remove ${r.holiday.name}`}>
        <Trash2 aria-hidden className="h-4 w-4" />
      </Button>
    </div>
  );

  const noticeCell = (r: HolidayRow) => r.notice
    ? <span className="text-sm text-secondary">Sent by {r.notice.sentByName}</span>
    : r.past ? <span className="text-sm text-muted">—</span> : <span className="text-sm text-muted">Not sent</span>;

  if (!holidays) return <div className="space-y-3" aria-busy="true" aria-label="Loading holidays"><Skeleton className="h-10 w-full" /><Skeleton className="h-80 w-full" /></div>;

  return (
    <div className="space-y-4">
      {due.length > 0 && (
        <section aria-labelledby="notices-due" className="rounded-lg border border-amber-200 bg-warning-50 p-4 dark:border-amber-900 dark:bg-amber-950">
          <h2 id="notices-due" className="flex items-center gap-2 text-sm font-semibold text-warning-700 dark:text-amber-200"><Bell aria-hidden className="h-4 w-4" /> Holiday notice to send</h2>
          <ul className="mt-3 space-y-2">
            {due.map(h => (
              <li key={h.date} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200 bg-surface-card px-3 py-2.5 dark:border-amber-900">
                <span>
                  <span className="block font-semibold text-primary"><bdi>{h.name}</bdi></span>
                  <span className="block text-sm text-secondary">{fmtWeekdayDateYear(h.date)} · {whenLabel(h.date)}</span>
                </span>
                <Button size="sm" onClick={() => setNotifying(h)}><Bell aria-hidden className="h-4 w-4" /> Send notice</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {years.length > 0 ? (
          <Tabs value={activeYear} onValueChange={setYear}>
            <TabsList aria-label="Year">
              {years.map(y => (
                <TabsTrigger key={y} value={y} aria-controls="holidays-results" className="gap-1.5">{y}<span className="tabular-nums text-muted">{holidays.filter(h => h.date.startsWith(y)).length}</span></TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        ) : <span />}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setResetting(true)}><RotateCcw aria-hidden className="h-4 w-4" /> Reset to defaults</Button>
          <Button onClick={() => setAdding(true)}><CalendarPlus aria-hidden className="h-4 w-4" /> Add holiday</Button>
        </div>
      </div>

      <details className="group rounded-md border border-border bg-surface-card text-sm">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
          <Info aria-hidden className="h-4 w-4 text-muted" /> How notices and moved dates work
        </summary>
        <div className="max-w-[72ch] space-y-2 border-t border-border px-4 py-3 text-secondary">
          <p><span className="font-medium text-primary">Notices.</span> From 3 days before a holiday, the people who can send notices see a reminder in their bell and here. Sending posts an announcement to everyone (Home and the bell); revoking removes it from everyone&apos;s feed.</p>
          <p><span className="font-medium text-primary">Moving.</span> Moves the day off to any date. Egyptian labour law lets a non-Islamic holiday that falls Sunday to Wednesday be observed on the nearest Thursday, so that Thursday is suggested.</p>
        </div>
      </details>

      <section id="holidays-results" aria-label="Holidays">
      {rows.length === 0 ? (
        <EmptyState className="rounded-lg border border-border bg-surface-card" icon={<CalendarPlus className="h-8 w-8" aria-hidden />}
          title={years.length ? `No holidays in ${activeYear}` : "No holidays yet"} description="Add one, or reset to the default Egyptian holidays."
          action={<Button onClick={() => setAdding(true)}><CalendarPlus aria-hidden className="h-4 w-4" /> Add holiday</Button>} />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-lg border border-border bg-surface-card shadow-sm lg:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Date</TableHead><TableHead>Holiday</TableHead><TableHead>Type</TableHead><TableHead>Notice</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(r => (
                  <TableRow key={r.holiday.date} className={cn(r.past && "text-muted")}>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      <span className={r.past ? "text-muted" : "text-primary"}>{fmtWeekdayDateYear(r.holiday.date)}</span>
                      {r.past ? <span className="ml-2 text-xs text-muted">Passed</span> : <span className="ml-2 text-xs text-secondary">{whenLabel(r.holiday.date)}</span>}
                    </TableCell>
                    <TableCell className={cn("font-medium", r.past ? "text-secondary" : "text-primary")} dir="auto">{r.holiday.name}</TableCell>
                    <TableCell><KindPill kind={r.holiday.kind} /></TableCell>
                    <TableCell>{noticeCell(r)}</TableCell>
                    <TableCell>{rowActions(r)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="space-y-2 lg:hidden">
            {rows.map(r => (
              <li key={r.holiday.date} className="rounded-lg border border-border bg-surface-card p-3 shadow-sm">
                <div className="flex flex-wrap items-center gap-1.5">
                  <KindPill kind={r.holiday.kind} />
                  {r.past ? <Badge className="py-0.5">Passed</Badge> : r.notice && <Badge tone="success" className="py-0.5">Notice sent</Badge>}
                </div>
                <p className={cn("mt-2 font-semibold", r.past ? "text-secondary" : "text-primary")} dir="auto">{r.holiday.name}</p>
                <p className="text-sm tabular-nums text-secondary">{fmtWeekdayDateYear(r.holiday.date)}{!r.past && ` · ${whenLabel(r.holiday.date)}`}</p>
                <div className="mt-3 border-t border-border pt-3">{rowActions(r)}</div>
              </li>
            ))}
          </ul>
        </>
      )}
      </section>

      <AddHolidayDialog open={adding} onOpenChange={setAdding} existing={holidays}
        onAdd={h => { addHoliday(h); setYear(h.date.slice(0, 4)); refresh(); }} />
      <MoveHolidayDialog target={moving} onOpenChange={o => { if (!o) setMoving(null); }}
        onDateChange={d => setMoving(m => (m ? { ...m, newDate: d } : m))}
        existing={holidays} noticeSent={!!moving && notices.some(n => n.holidayDate === moving.holiday.date)}
        onConfirm={() => { if (moving?.newDate) { move(moving.holiday, moving.newDate); setMoving(null); } }} />
      <ConfirmDialog open={notifying !== null} onOpenChange={o => { if (!o) setNotifying(null); }} variant="default"
        title={notifying ? `Send the notice for ${notifying.name}?` : ""}
        description={notifying ? `Everyone gets a bell notification and a Home announcement now: "${fmtLongDate(notifying.date)} is a public holiday." It stays until the holiday passes.` : ""}
        confirmLabel="Send notice" onConfirm={() => { if (notifying) sendNotice(notifying); setNotifying(null); }} />
      <ConfirmDialog open={revoking !== null} onOpenChange={o => { if (!o) setRevoking(null); }}
        title={revoking ? `Revoke the notice for ${revoking.name}?` : ""}
        description="The notification and the Home announcement disappear for everyone right away. To tell people again you have to send a new notice."
        confirmLabel="Revoke notice" onConfirm={() => { if (revoking) revokeNotice(revoking); setRevoking(null); }} />
      <ConfirmDialog open={removing !== null} onOpenChange={o => { if (!o) setRemoving(null); }}
        title={removing ? `Remove ${removing.holiday.name}?` : ""}
        description={removing ? `${fmtWeekdayDateYear(removing.holiday.date)} becomes a normal working day${removing.notice ? ", and the notice already sent is revoked" : ""}. Late-arrival deductions apply again on that day.` : ""}
        confirmLabel="Remove holiday" onConfirm={() => { if (removing) remove(removing); setRemoving(null); }} />
      <ConfirmDialog open={resetting} onOpenChange={setResetting}
        title="Reset to the default Egyptian holidays?"
        description="Holidays you added or moved are replaced by the default list. Notices already sent stay."
        confirmLabel="Reset holidays" onConfirm={() => { resetHolidays(); setResetting(false); setYear(null); refresh(); }} />
    </div>
  );
}
