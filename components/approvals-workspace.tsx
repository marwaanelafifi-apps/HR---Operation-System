"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Clock3, Eye, FileText, LogIn, MapPin, Palmtree, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { approveReschedule, decide, loadRequests, onRequestsChanged, type ExcuseRequest, type VisitRequest } from "@/lib/requests-store";
import { decideHR, loadHRRequests, onHRRequestsChanged, type LetterRequest, type VacationRequest } from "@/lib/hr-requests-store";

type StatusFilter = "pending" | "approved" | "rejected" | "cancellation_pending" | "cancelled" | "all";
type TypeFilter = "all" | "visit" | "excuse" | "vacation" | "letter";
type Item =
  | { kind: "visit"; at: string; data: VisitRequest }
  | { kind: "excuse"; at: string; data: ExcuseRequest }
  | { kind: "vacation"; at: string; data: VacationRequest }
  | { kind: "letter"; at: string; data: LetterRequest };

const statusFilters: { key: StatusFilter; label: string }[] = [
  { key: "pending", label: "Waiting" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Declined" },
  { key: "all", label: "All" },
];

const typeFilters: { key: TypeFilter; label: string }[] = [
  { key: "all", label: "All types" },
  { key: "visit", label: "Meetings" },
  { key: "excuse", label: "Excuses" },
  { key: "vacation", label: "Vacations" },
  { key: "letter", label: "HR Letters" },
];

function TabBar<T extends string>({ options, value, onChange }: { options: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-2xl border border-[#DCE9E6] bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
      {options.map((o) => (
        <button
          key={o.key}
          onClick={() => onChange(o.key)}
          className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition ${value === o.key ? "bg-[#0B4F4B] text-white" : "text-slate-500 hover:text-[#0B4F4B] dark:text-slate-400"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ApprovalsWorkspace() {
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [excuses, setExcuses] = useState<ExcuseRequest[]>([]);
  const [vacations, setVacations] = useState<VacationRequest[]>([]);
  const [letters, setLetters] = useState<LetterRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const refreshMain = () => { const s = loadRequests(); setVisits(s.visits); setExcuses(s.excuses); };
    const refreshHR = () => { const s = loadHRRequests(); setVacations(s.vacations); setLetters(s.letters); };
    refreshMain(); refreshHR();
    setReady(true);
    const u1 = onRequestsChanged(refreshMain);
    const u2 = onHRRequestsChanged(refreshHR);
    return () => { u1(); u2(); };
  }, []);

  const allItems: Item[] = [
    ...visits.map((data) => ({ kind: "visit" as const, at: data.date, data })),
    ...excuses.map((data) => ({ kind: "excuse" as const, at: data.date, data })),
    ...vacations.map((data) => ({ kind: "vacation" as const, at: data.fromDate, data })),
    ...letters.map((data) => ({ kind: "letter" as const, at: data.submittedAt.slice(0, 10), data })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const WAITING_STATUSES = ["pending", "cancellation_pending", "reschedule_pending"];
  const items = allItems
    .filter((i) => typeFilter === "all" || i.kind === typeFilter)
    .filter((i) => {
      if (statusFilter === "all") return true;
      if (statusFilter === "pending") return WAITING_STATUSES.includes(i.data.status);
      return i.data.status === statusFilter;
    });

  const waiting = allItems.filter(i => ["pending", "cancellation_pending", "reschedule_pending"].includes(i.data.status)).length;

  return (
    <div className="space-y-5 pb-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0B4F4B] dark:text-[#8FD4C6]">For CEO and GM</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">Approvals</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          {ready && waiting > 0 ? `${waiting} request${waiting !== 1 ? "s" : ""} waiting for a decision.` : "Nothing is waiting for a decision."}
        </p>
      </header>

      <div className="flex flex-wrap gap-3">
        <TabBar options={typeFilters} value={typeFilter} onChange={setTypeFilter} />
        <TabBar options={statusFilters} value={statusFilter} onChange={setStatusFilter} />
      </div>

      {ready && items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#DCE9E6] bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No requests here</p>
          <p className="mt-1 text-sm text-slate-500">No requests match this filter.</p>
        </div>
      )}

      <ul className="grid gap-3 lg:grid-cols-2">
        {items.map((item) => (
          <li key={`${item.kind}-${item.data.id}`}>
            {item.kind === "visit" && item.data.status === "cancellation_pending" ? <CancellationCard req={item.data} /> :
             item.kind === "visit" && item.data.status === "reschedule_pending" ? <RescheduleCard req={item.data} /> :
             item.kind === "visit" ? <VisitCard req={item.data} /> :
             item.kind === "excuse" ? <ExcuseCard req={item.data} /> :
             item.kind === "vacation" ? <VacationCard req={item.data} /> :
             <LetterCard req={item.data} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

function extractPlaceName(url: string): string {
  try {
    const m = url.match(/\/place\/([^/@?]+)/);
    if (m) return decodeURIComponent(m[1].replace(/\+/g, " "));
  } catch { /* ignore */ }
  return "Open in Maps";
}

function MeetingDetailsModal({ req, onClose, cardKind }: {
  req: VisitRequest;
  onClose: () => void;
  cardKind: "visit" | "reschedule" | "cancellation";
}) {
  const [declining, setDeclining] = useState(false);
  const [approving, setApproving] = useState(false);
  const [note, setNote] = useState("");
  const [checkInOverride, setCheckInOverride] = useState<"auto" | "field" | "office">("auto");

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [onClose]);

  function doApproveVisit() {
    const override = checkInOverride === "field" ? { checkIn: true, checkOut: false } : checkInOverride === "office" ? { checkIn: false, checkOut: false } : undefined;
    decide("visit", req.id, "approved", undefined, override);
    onClose();
  }
  function doDeclineVisit() { decide("visit", req.id, "rejected", note.trim() || undefined); onClose(); }
  function doApproveReschedule() { approveReschedule(req.id); onClose(); }
  function doDeclineReschedule() { decide("visit", req.id, "approved", note.trim() || undefined); onClose(); }
  function doApproveCancellation() { decide("visit", req.id, "cancelled", undefined); onClose(); }
  function doDeclineCancellation() { decide("visit", req.id, "approved", note.trim() || undefined); onClose(); }

  const rows: [string, string | undefined][] = [
    ["Employee", `${req.employeeName} · ${req.employeeRole}`],
    ["Date & time", `${req.date} at ${req.time}`],
    ...(cardKind === "reschedule" ? [["New date", `${req.rescheduleDate} at ${req.rescheduleTime}`] as [string, string]] : []),
    ["Client", `${req.clientName} · ${req.clientNumber}`],
    ["Zone", req.zone],
    ["Location", req.meetingLocation],
    ["Preference", req.checkInPreference ? `Check-in: ${req.checkInPreference}` : undefined],
    ...(req.notes ? [["Notes", req.notes] as [string, string]] : []),
    ...(cardKind === "reschedule" && req.rescheduleReason ? [["Reschedule reason", req.rescheduleReason] as [string, string]] : []),
    ...(cardKind === "cancellation" && req.cancelReason ? [["Cancel reason", req.cancelReason] as [string, string]] : []),
    ...(req.submittedAt ? [["Submitted", req.submittedAt] as [string, string]] : []),
  ];

  const headerColor = cardKind === "cancellation" ? "bg-rose-50 text-rose-500 dark:bg-rose-950" : cardKind === "reschedule" ? "bg-blue-50 text-blue-500 dark:bg-blue-950" : "bg-[#E8F3F1] text-[#0B4F4B] dark:bg-[#133E3C] dark:text-[#8FD4C6]";
  const headerLabel = cardKind === "cancellation" ? "Cancellation Request" : cardKind === "reschedule" ? "Reschedule Request" : "Client Meeting";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#DCE9E6] bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#DCE9E6] px-5 py-4 dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <span className={`grid h-8 w-8 place-items-center rounded-lg ${headerColor}`}><MapPin className="h-4 w-4" /></span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{headerLabel}</p>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{req.projectName}</p>
            </div>
          </div>
          <button onClick={onClose} className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
        </div>

        {/* Details */}
        <dl className="max-h-[50vh] divide-y divide-[#DCE9E6] overflow-y-auto dark:divide-slate-700">
          {rows.filter(([, v]) => v).map(([k, v]) => {
            const isUrl = typeof v === "string" && (v.startsWith("http://") || v.startsWith("https://"));
            const isNew = k === "New date";
            return (
              <div key={k} className="grid grid-cols-[110px_1fr] gap-3 px-5 py-2.5">
                <dt className={`pt-0.5 text-xs ${isNew ? "font-semibold text-blue-600 dark:text-blue-400" : "text-slate-500"}`}>{k}</dt>
                <dd className={`text-sm ${isNew ? "font-semibold text-slate-900 dark:text-slate-100" : "text-slate-800 dark:text-slate-200"}`}>
                  {isUrl ? (
                    <a href={v} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#0B4F4B] underline underline-offset-2 hover:text-[#063C39] dark:text-[#8FD4C6]">
                      {extractPlaceName(v)} ↗
                    </a>
                  ) : v}
                </dd>
              </div>
            );
          })}
        </dl>

        {/* Actions */}
        <div className="border-t border-[#DCE9E6] px-5 py-4 dark:border-slate-700">
          {/* Visit: decline flow */}
          {cardKind === "visit" && declining && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Reason for declining (optional)</label>
              <input value={note} onChange={e => setNote(e.target.value)} className="w-full rounded-lg border border-[#DCE9E6] bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700" />
              <div className="flex gap-2">
                <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setDeclining(false)}>Back</Button>
                <Button className="h-8 bg-rose-600 px-3 text-xs text-white hover:bg-rose-700" onClick={doDeclineVisit}><X className="h-3.5 w-3.5" />Decline</Button>
              </div>
            </div>
          )}
          {/* Visit: check-in override flow */}
          {cardKind === "visit" && approving && !declining && (
            <div className="space-y-2.5 rounded-xl border border-[#DCE9E6] bg-[#E8F3F1] p-3 dark:border-slate-700 dark:bg-[#0d2f2d]">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#0B4F4B] dark:text-[#8FD4C6]">Check-in override</p>
              <div className="space-y-1">
                {(["auto", "field", "office"] as const).map(opt => (
                  <label key={opt} className="flex cursor-pointer items-center gap-2 py-0.5">
                    <input type="radio" name={`modal-override-${req.id}`} checked={checkInOverride === opt} onChange={() => setCheckInOverride(opt)} className="h-3.5 w-3.5 accent-[#0B4F4B]" />
                    <span className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200">
                      <LogIn className="h-3 w-3 shrink-0 text-[#0B4F4B] dark:text-[#8FD4C6]" />
                      {opt === "auto" && "Employee's own preference"}
                      {opt === "field" && "Force from meeting zone"}
                      {opt === "office" && "Force from office"}
                    </span>
                  </label>
                ))}
              </div>
              <p className="text-[10px] text-slate-500">Checkout is always chosen by the employee.</p>
              <div className="flex gap-2">
                <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setApproving(false)}>Back</Button>
                <Button className="h-8 flex-1 bg-[#0B4F4B] px-3 text-xs text-white hover:bg-[#063C39]" onClick={doApproveVisit}><Check className="h-3.5 w-3.5" />Confirm approve</Button>
              </div>
            </div>
          )}
          {/* Visit: main buttons */}
          {cardKind === "visit" && !declining && !approving && (
            <div className="flex gap-2">
              <Button className="h-8 flex-1 bg-[#0B4F4B] px-3 text-xs text-white hover:bg-[#063C39]" onClick={() => setApproving(true)}><Check className="h-3.5 w-3.5" />Approve</Button>
              <Button variant="outline" className="h-8 flex-1 px-3 text-xs" onClick={() => setDeclining(true)}>Decline</Button>
            </div>
          )}

          {/* Reschedule: decline flow */}
          {cardKind === "reschedule" && declining && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Note (optional)</label>
              <input value={note} onChange={e => setNote(e.target.value)} className="w-full rounded-lg border border-[#DCE9E6] bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700" placeholder="Why is rescheduling declined?" />
              <div className="flex gap-2">
                <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setDeclining(false)}>Back</Button>
                <Button className="h-8 flex-1 bg-[#0B4F4B] px-3 text-xs text-white hover:bg-[#063C39]" onClick={doDeclineReschedule}><Check className="h-3.5 w-3.5" />Keep original</Button>
              </div>
            </div>
          )}
          {cardKind === "reschedule" && !declining && (
            <div className="flex gap-2">
              <Button className="h-8 flex-1 bg-blue-600 px-3 text-xs text-white hover:bg-blue-700" onClick={doApproveReschedule}><Check className="h-3.5 w-3.5" />Approve reschedule</Button>
              <Button variant="outline" className="h-8 flex-1 px-3 text-xs" onClick={() => setDeclining(true)}>Decline</Button>
            </div>
          )}

          {/* Cancellation: decline flow */}
          {cardKind === "cancellation" && declining && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Note (optional)</label>
              <input value={note} onChange={e => setNote(e.target.value)} className="w-full rounded-lg border border-[#DCE9E6] bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700" placeholder="Why is this cancellation declined?" />
              <div className="flex gap-2">
                <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setDeclining(false)}>Back</Button>
                <Button className="h-8 flex-1 bg-[#0B4F4B] px-3 text-xs text-white hover:bg-[#063C39]" onClick={doDeclineCancellation}><Check className="h-3.5 w-3.5" />Keep meeting</Button>
              </div>
            </div>
          )}
          {cardKind === "cancellation" && !declining && (
            <div className="flex gap-2">
              <Button variant="outline" className="h-8 flex-1 border-[#0B4F4B] px-3 text-xs text-[#0B4F4B] hover:bg-[#E8F3F1]" onClick={() => setDeclining(true)}>Decline</Button>
              <Button className="h-8 flex-1 bg-rose-600 px-3 text-xs text-white hover:bg-rose-700" onClick={doApproveCancellation}><Check className="h-3.5 w-3.5" />Cancel meeting</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function RescheduleCard({ req }: { req: VisitRequest }) {
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [details, setDetails] = useState(false);

  function approveRescheduleReq() { approveReschedule(req.id); }
  function declineReschedule() { decide("visit", req.id, "approved", note.trim() || undefined); setDeclining(false); }

  return (
    <>
      {details && <MeetingDetailsModal req={req} cardKind="reschedule" onClose={() => setDetails(false)} />}
      <article className="rounded-2xl border border-blue-200 bg-white p-4 dark:border-blue-900 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-500 dark:bg-blue-950"><Clock3 className="h-4 w-4" /></span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-500">Reschedule Request</p>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{req.employeeName}<span className="font-normal text-slate-500"> · {req.employeeRole}</span></p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setDetails(true)} className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-[#0B4F4B] dark:hover:bg-slate-800" title="View meeting details"><Eye className="h-3.5 w-3.5" /></button>
          <Badge tone="warning">Pending</Badge>
        </div>
      </div>

      <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">{req.projectName}</p>

      <dl className="mt-2 space-y-1 border-t border-[#DCE9E6] pt-2.5 text-xs dark:border-slate-800">
        <div className="grid grid-cols-[80px_1fr] gap-2">
          <dt className="text-slate-500">Current</dt>
          <dd className="text-slate-700 dark:text-slate-200">{req.date} at {req.time}</dd>
        </div>
        <div className="grid grid-cols-[80px_1fr] gap-2">
          <dt className="font-semibold text-blue-600 dark:text-blue-400">New date</dt>
          <dd className="font-semibold text-slate-900 dark:text-slate-100">{req.rescheduleDate} at {req.rescheduleTime}</dd>
        </div>
        <div className="grid grid-cols-[80px_1fr] gap-2">
          <dt className="text-slate-500">Client</dt>
          <dd className="text-slate-700 dark:text-slate-200">{req.clientName} · {req.clientNumber}</dd>
        </div>
        {req.rescheduleReason && (
          <div className="grid grid-cols-[80px_1fr] gap-2">
            <dt className="text-slate-500">Reason</dt>
            <dd className="text-slate-700 dark:text-slate-200">{req.rescheduleReason}</dd>
          </div>
        )}
        {req.rescheduleRequestedAt && (
          <div className="grid grid-cols-[80px_1fr] gap-2">
            <dt className="text-slate-400">Requested</dt>
            <dd className="text-slate-400">{req.rescheduleRequestedAt}</dd>
          </div>
        )}
      </dl>

      <div className="mt-3 border-t border-[#DCE9E6] pt-3 dark:border-slate-800">
        {declining ? (
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Note (optional)</label>
            <input value={note} onChange={e => setNote(e.target.value)} className="w-full rounded-lg border border-[#DCE9E6] bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700" placeholder="Why is rescheduling declined?" />
            <div className="flex gap-2">
              <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setDeclining(false)}>Back</Button>
              <Button className="h-8 flex-1 bg-[#0B4F4B] px-3 text-xs text-white hover:bg-[#063C39]" onClick={declineReschedule}><Check className="h-3.5 w-3.5" />Keep original</Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button className="h-8 flex-1 bg-blue-600 px-3 text-xs text-white hover:bg-blue-700" onClick={approveRescheduleReq}>
              <Check className="h-3.5 w-3.5" />Approve reschedule
            </Button>
            <Button variant="outline" className="h-8 flex-1 px-3 text-xs" onClick={() => setDeclining(true)}>Decline</Button>
          </div>
        )}
      </div>
    </article>
    </>
  );
}

function CancellationCard({ req }: { req: VisitRequest }) {
  const [note, setNote] = useState("");
  const [declining, setDeclining] = useState(false);
  const [details, setDetails] = useState(false);

  function approveCancellation() { decide("visit", req.id, "cancelled", note.trim() || undefined); }
  function declineCancellation() { decide("visit", req.id, "approved", note.trim() || undefined); setDeclining(false); }

  return (
    <>
      {details && <MeetingDetailsModal req={req} cardKind="cancellation" onClose={() => setDetails(false)} />}
      <article className="rounded-2xl border border-rose-200 bg-white p-4 dark:border-rose-900 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-rose-50 text-rose-500 dark:bg-rose-950"><AlertTriangle className="h-4 w-4" /></span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-rose-500">Cancellation Request</p>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{req.employeeName}<span className="font-normal text-slate-500"> · {req.employeeRole}</span></p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setDetails(true)} className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-[#0B4F4B] dark:hover:bg-slate-800" title="View meeting details"><Eye className="h-3.5 w-3.5" /></button>
          <Badge tone="warning">Pending</Badge>
        </div>
      </div>

      <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">{req.projectName}</p>

      <dl className="mt-2 space-y-1 border-t border-[#DCE9E6] pt-2.5 text-xs dark:border-slate-800">
        <div className="grid grid-cols-[64px_1fr] gap-2">
          <dt className="text-slate-500">Date</dt>
          <dd className="text-slate-700 dark:text-slate-200">{req.date} at {req.time}</dd>
        </div>
        <div className="grid grid-cols-[64px_1fr] gap-2">
          <dt className="text-slate-500">Client</dt>
          <dd className="text-slate-700 dark:text-slate-200">{req.clientName} · {req.clientNumber}</dd>
        </div>
        <div className="grid grid-cols-[64px_1fr] gap-2">
          <dt className="text-slate-500">Zone</dt>
          <dd className="text-slate-700 dark:text-slate-200">{req.zone}</dd>
        </div>
        <div className="grid grid-cols-[64px_1fr] gap-2">
          <dt className="font-semibold text-rose-600 dark:text-rose-400">Reason</dt>
          <dd className="text-slate-900 dark:text-slate-100">{req.cancelReason}</dd>
        </div>
        {req.cancelRequestedAt && (
          <div className="grid grid-cols-[64px_1fr] gap-2">
            <dt className="text-slate-400">Requested</dt>
            <dd className="text-slate-400">{req.cancelRequestedAt}</dd>
          </div>
        )}
      </dl>

      <div className="mt-3 border-t border-[#DCE9E6] pt-3 dark:border-slate-800">
        {declining ? (
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Note (optional)</label>
            <input value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-lg border border-[#DCE9E6] bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700" placeholder="Why is this cancellation declined?" />
            <div className="flex gap-2">
              <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setDeclining(false)}>Back</Button>
              <Button className="h-8 flex-1 bg-[#0B4F4B] px-3 text-xs text-white hover:bg-[#063C39]" onClick={declineCancellation}><Check className="h-3.5 w-3.5" />Keep meeting</Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline" className="h-8 flex-1 border-[#0B4F4B] px-3 text-xs text-[#0B4F4B] hover:bg-[#E8F3F1]" onClick={() => setDeclining(true)}>
              Decline
            </Button>
            <Button className="h-8 flex-1 bg-rose-600 px-3 text-xs text-white hover:bg-rose-700" onClick={approveCancellation}>
              <Check className="h-3.5 w-3.5" />Cancel meeting
            </Button>
          </div>
        )}
      </div>
    </article>
    </>
  );
}

function VisitCard({ req }: { req: VisitRequest }) {
  const [note, setNote] = useState("");
  const [declining, setDeclining] = useState(false);
  const [approving, setApproving] = useState(false);
  const [details, setDetails] = useState(false);
  const [checkInOverride, setCheckInOverride] = useState<"auto" | "field" | "office">("auto");

  const tone = req.status === "approved" ? "success" : req.status === "rejected" ? "danger" : "warning";
  const label = req.status === "approved" ? "Approved" : req.status === "rejected" ? "Declined" : "Waiting";

  function confirmApprove() {
    const override = checkInOverride === "field"
      ? { checkIn: true, checkOut: false }
      : checkInOverride === "office"
        ? { checkIn: false, checkOut: false }
        : undefined;
    decide("visit", req.id, "approved", undefined, override);
    setApproving(false);
  }

  return (
    <>
      {details && <MeetingDetailsModal req={req} cardKind="visit" onClose={() => setDetails(false)} />}
      <article className="rounded-2xl border border-[#DCE9E6] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#E8F3F1] text-[#0B4F4B] dark:bg-[#133E3C] dark:text-[#8FD4C6]"><MapPin className="h-4 w-4" /></span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Client Meeting</p>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{req.employeeName}<span className="font-normal text-slate-500"> · {req.employeeRole}</span></p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setDetails(true)} className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-[#0B4F4B] dark:hover:bg-slate-800" title="View meeting details"><Eye className="h-3.5 w-3.5" /></button>
          <Badge tone={tone}>{label}</Badge>
        </div>
      </div>

      <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">{req.projectName}</p>
      <p className="text-xs text-slate-400">{req.date} at {req.time}</p>

      <dl className="mt-2 space-y-1 border-t border-[#DCE9E6] pt-2.5 text-xs dark:border-slate-800">
        {([["Client", `${req.clientName} · ${req.clientNumber}`], ["Zone", req.zone], ["Location", req.meetingLocation], ...(req.notes ? [["Notes", req.notes]] : [])] as [string, string][]).map(([k, v]) => (
          <div key={k} className="grid grid-cols-[64px_1fr] gap-2">
            <dt className="text-slate-500">{k}</dt>
            <dd className="text-slate-700 dark:text-slate-200">{v}</dd>
          </div>
        ))}
      </dl>

      {req.status === "approved" && req.attendanceOverride && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-[#DCE9E6] bg-[#E8F3F1] px-2.5 py-1.5 dark:border-slate-700 dark:bg-[#0d2f2d]">
          <LogIn className="h-3 w-3 text-[#0B4F4B] dark:text-[#8FD4C6]" />
          <span className="text-[11px] font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]">
            {req.attendanceOverride.checkIn ? "Check-in: Meeting zone" : "Check-in: Office"}
          </span>
        </div>
      )}

      {req.decisionNote && (
        <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">Note: {req.decisionNote}</p>
      )}

      {req.status === "pending" && (
        <div className="mt-3 border-t border-[#DCE9E6] pt-3 dark:border-slate-800">
          {declining ? (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">Reason for declining (optional)</label>
              <input value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-lg border border-[#DCE9E6] bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700" />
              <div className="flex gap-2">
                <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setDeclining(false)}>Back</Button>
                <Button className="h-8 bg-rose-600 px-3 text-xs text-white hover:bg-rose-700" onClick={() => decide("visit", req.id, "rejected", note)}><X className="h-3.5 w-3.5" />Decline</Button>
              </div>
            </div>
          ) : approving ? (
            <div className="space-y-2.5 rounded-xl border border-[#DCE9E6] bg-[#E8F3F1] p-3 dark:border-slate-700 dark:bg-[#0d2f2d]">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#0B4F4B] dark:text-[#8FD4C6]">Check-in override</p>
              <div className="space-y-1">
                {(["auto", "field", "office"] as const).map((opt) => (
                  <label key={opt} className="flex cursor-pointer items-center gap-2 rounded-md py-0.5">
                    <input
                      type="radio"
                      name={`checkin-override-${req.id}`}
                      checked={checkInOverride === opt}
                      onChange={() => setCheckInOverride(opt)}
                      className="h-3.5 w-3.5 accent-[#0B4F4B]"
                    />
                    <span className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200">
                      <LogIn className="h-3 w-3 shrink-0 text-[#0B4F4B] dark:text-[#8FD4C6]" />
                      {opt === "auto" && "Employee's own preference"}
                      {opt === "field" && "Force from meeting zone"}
                      {opt === "office" && "Force from office"}
                    </span>
                  </label>
                ))}
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">Checkout is always chosen by the employee.</p>
              <div className="flex gap-2">
                <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setApproving(false)}>Back</Button>
                <Button className="h-8 flex-1 bg-[#0B4F4B] px-3 text-xs text-white hover:bg-[#063C39]" onClick={confirmApprove}><Check className="h-3.5 w-3.5" />Confirm approve</Button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button className="h-8 flex-1 bg-[#0B4F4B] px-3 text-xs text-white hover:bg-[#063C39]" onClick={() => setApproving(true)}><Check className="h-3.5 w-3.5" />Approve</Button>
              <Button variant="outline" className="h-8 flex-1 px-3 text-xs" onClick={() => setDeclining(true)}>Decline</Button>
            </div>
          )}
        </div>
      )}
    </article>
    </>
  );
}

function ExcuseCard({ req }: { req: ExcuseRequest }) {
  return (
    <Card
      icon={<Clock3 className="h-4 w-4" />}
      kind="Excuse"
      who={req.employeeName}
      role=""
      status={req.status}
      when={`${req.date} · ${req.slot} slot (1 hour)`}
      title={`${req.slot} excuse`}
      detail={[["Reason", req.reason]]}
      decisionNote={req.decisionNote}
      onDecide={(status, note) => decide("excuse", req.id, status, note)}
    />
  );
}

function VacationCard({ req }: { req: VacationRequest }) {
  const days = Math.round((new Date(req.toDate).getTime() - new Date(req.fromDate).getTime()) / 86400000) + 1;
  return (
    <Card
      icon={<Palmtree className="h-4 w-4" />}
      kind="Vacation"
      who={req.employeeName}
      role=""
      status={req.status}
      when={req.fromDate === req.toDate ? req.fromDate : `${req.fromDate} → ${req.toDate} (${days} days)`}
      title="Vacation request"
      detail={[["Reason", req.reason]]}
      decisionNote={req.decisionNote}
      onDecide={(status, note) => decideHR("vacation", req.id, status, note)}
    />
  );
}

function LetterCard({ req }: { req: LetterRequest }) {
  const detail: [string, string][] = [
    ["Purpose", req.purpose],
    ...(req.addressedTo ? [["Addressed to", req.addressedTo] as [string, string]] : []),
    ...(req.neededBy ? [["Needed by", req.neededBy] as [string, string]] : []),
  ];
  return (
    <Card
      icon={<FileText className="h-4 w-4" />}
      kind="HR Letter"
      who={req.employeeName}
      role=""
      status={req.status}
      when={req.submittedAt.slice(0, 10)}
      title={req.letterType ?? "HR Letter"}
      detail={detail}
      decisionNote={req.decisionNote}
      onDecide={(status, note) => decideHR("letter", req.id, status, note)}
    />
  );
}

type CardProps = {
  icon: React.ReactNode;
  kind: string;
  who: string;
  role: string;
  status: string;
  when: string;
  title: string;
  detail: [string, string][];
  decisionNote?: string;
  onDecide: (status: "approved" | "rejected", note?: string) => void;
};

function Card({ icon, kind, who, role, status, when, title, detail, decisionNote, onDecide }: CardProps) {
  const [note, setNote] = useState("");
  const [declining, setDeclining] = useState(false);
  const tone = status === "approved" ? "success" : status === "rejected" ? "danger" : "warning";
  const label = status === "approved" ? "Approved" : status === "rejected" ? "Declined" : "Waiting";

  return (
    <article className="rounded-2xl border border-[#DCE9E6] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#E8F3F1] text-[#0B4F4B] dark:bg-[#133E3C] dark:text-[#8FD4C6]">{icon}</span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{kind}</p>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{who}{role && <span className="font-normal text-slate-500"> · {role}</span>}</p>
          </div>
        </div>
        <Badge tone={tone}>{label}</Badge>
      </div>

      <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
      <p className="text-xs text-slate-400">{when}</p>

      <dl className="mt-2 space-y-1 border-t border-[#DCE9E6] pt-2.5 text-xs dark:border-slate-800">
        {detail.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[76px_1fr] gap-2">
            <dt className="text-slate-500">{k}</dt>
            <dd className="text-slate-700 dark:text-slate-200">{v}</dd>
          </div>
        ))}
      </dl>

      {decisionNote && (
        <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">Note: {decisionNote}</p>
      )}

      {status === "pending" && (
        <div className="mt-3 border-t border-[#DCE9E6] pt-3 dark:border-slate-800">
          {declining ? (
            <div className="space-y-2">
              <label htmlFor={`note-${title}-${when}`} className="block text-xs font-medium text-slate-600 dark:text-slate-300">Reason for declining (optional)</label>
              <input
                id={`note-${title}-${when}`}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-lg border border-[#DCE9E6] bg-transparent px-2.5 py-1.5 text-xs dark:border-slate-700"
              />
              <div className="flex gap-2">
                <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => setDeclining(false)}>Back</Button>
                <Button className="h-8 bg-rose-600 px-3 text-xs text-white hover:bg-rose-700" onClick={() => onDecide("rejected", note)}><X className="h-3.5 w-3.5" />Decline</Button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button className="h-8 flex-1 bg-[#0B4F4B] px-3 text-xs text-white hover:bg-[#063C39]" onClick={() => onDecide("approved")}><Check className="h-3.5 w-3.5" />Approve</Button>
              <Button variant="outline" className="h-8 flex-1 px-3 text-xs" onClick={() => setDeclining(true)}>Decline</Button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
