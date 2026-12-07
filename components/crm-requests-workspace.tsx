"use client";

import { useEffect, useState } from "react";
import {
  Check, ChevronDown, ChevronUp, Phone, Plus, TrendingUp, Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page-header";
import {
  addCRMRequest, loadCRMRequests, onCRMChanged, LEAD_SOURCE_GROUPS,
  type CRMRequest,
} from "@/lib/crm-store";
import { loadCRMTaskConfig } from "@/lib/crm-task-config";
import { useIdentity } from "@/components/identity-context";
import { WAIcon } from "@/components/ui/wa-icon";
import { todayISO, fmtTimeShort, fmtWeekdayDate } from "@/lib/format";

const inputCls = "w-full rounded-xl border border-border bg-surface-card px-4 py-2.5 text-sm text-primary placeholder:text-muted focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-600/20";
const labelCls = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted";

// ── New request form (inside Dialog) ─────────────────────────────────────────
function RequestForm({ date, onClose }: { date: string; onClose: () => void }) {
  const { employeeId: ME_ID, employeeName: ME_NAME } = useIdentity();
  const [form, setForm] = useState({ clientName: "", clientNumber: "", leadSource: "", budget: "", feedback: "" });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  function set(k: keyof typeof form, v: string) { setForm(p => ({ ...p, [k]: v })); }
  const canSubmit = Object.values(form).every(v => v.trim());

  function handleSubmit() {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    addCRMRequest({ employeeId: ME_ID, employeeName: ME_NAME, date, ...form });
    setSubmitted(true);
    setSubmitting(false);
  }

  if (submitted) {
    return (
      <div className="rounded-2xl border border-success-200 bg-success-50 p-8 text-center dark:border-success-900 dark:bg-success-950/40">
        <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-success-100 dark:bg-success-900">
          <Check className="h-7 w-7 text-success-600 dark:text-success-400" />
        </div>
        <p className="text-base font-semibold text-success-800 dark:text-success-300">Request submitted!</p>
        <p className="mt-1 text-sm text-success-600 dark:text-success-400">{form.clientName} has been logged.</p>
        <div className="mt-5 flex justify-center gap-3">
          <Button size="sm" onClick={() => { setForm({ clientName: "", clientNumber: "", leadSource: "", budget: "", feedback: "" }); setSubmitted(false); }}>
            <Plus className="h-3 w-3" /> Add Another
          </Button>
          <Button size="sm" variant="outline" onClick={onClose}>Done</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls}>Client Name *</label>
          <input autoFocus type="text" value={form.clientName} onChange={e => set("clientName", e.target.value)} placeholder="Full name" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Client Number *</label>
          <input type="tel" inputMode="numeric" value={form.clientNumber} onChange={e => set("clientNumber", e.target.value.replace(/[^0-9+\-\s()]/g, ""))} placeholder="+20 1XX XXX XXXX" className={inputCls} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls}>Lead Source *</label>
          <select value={form.leadSource} onChange={e => set("leadSource", e.target.value)} className={`${inputCls} bg-surface-card`}>
            <option value="">Select source…</option>
            {LEAD_SOURCE_GROUPS.map(g => (
              <optgroup key={g.label} label={g.label}>
                {g.options.map(s => <option key={s} value={s}>{s}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>Budget *</label>
          <input type="text" value={form.budget} onChange={e => set("budget", e.target.value)} placeholder="e.g. EGP 2,500,000" className={inputCls} />
        </div>
      </div>
      <div>
        <label className={labelCls}>Feedback / Notes *</label>
        <textarea rows={4} value={form.feedback} onChange={e => set("feedback", e.target.value)} placeholder="Client interest, notes, outcome…" className={`${inputCls} resize-none`} />
      </div>
      <div className="flex justify-end gap-3 border-t border-border pt-4">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={handleSubmit} disabled={!canSubmit || submitting}>
          <Check className="h-4 w-4" /> Submit Request
        </Button>
      </div>
    </div>
  );
}

// ── Request card ──────────────────────────────────────────────────────────────
function RequestCard({ req, index }: { req: CRMRequest; index: number }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-2xl border border-border bg-surface-card">
      <div className="flex items-center gap-3 px-5 py-4">
        <button onClick={() => setExpanded(e => !e)} className="flex min-w-0 flex-1 items-center gap-4 text-left transition hover:opacity-80">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-900 dark:text-brand-300">
            <Users className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-primary">{req.clientName}</p>
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-700 dark:bg-brand-900 dark:text-brand-300">#{index + 1}</span>
            </div>
            <p className="text-xs text-muted">{req.leadSource} · {req.budget} · {fmtTimeShort(req.submittedAt)}</p>
          </div>
        </button>
        {req.clientNumber && (
          <div className="flex shrink-0 items-center gap-1">
            <a href={`tel:${req.clientNumber}`} className="grid h-8 w-8 place-items-center rounded-full bg-brand-50 text-brand-700 transition hover:bg-brand-100 dark:bg-brand-900 dark:text-brand-300">
              <Phone className="h-3.5 w-3.5" />
            </a>
            <a href={`https://wa.me/${req.clientNumber.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="grid h-8 w-8 place-items-center rounded-full bg-success-50 text-success-600 transition hover:bg-success-100 dark:bg-success-950/30 dark:text-success-400">
              <WAIcon />
            </a>
          </div>
        )}
        <button onClick={() => setExpanded(e => !e)} className="shrink-0 pl-1" tabIndex={-1} aria-hidden="true">
          {expanded ? <ChevronUp className="h-4 w-4 text-muted" /> : <ChevronDown className="h-4 w-4 text-muted" />}
        </button>
      </div>
      {expanded && (
        <div className="border-t border-border px-5 pb-4 pt-3">
          <dl className="grid gap-y-2 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Phone</dt>
              <dd className="mt-0.5 text-sm text-secondary">{req.clientNumber || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Budget</dt>
              <dd className="mt-0.5 text-sm font-semibold text-brand-700 dark:text-brand-300">{req.budget}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Lead Source</dt>
              <dd className="mt-0.5 text-sm text-secondary">{req.leadSource}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Submitted</dt>
              <dd className="mt-0.5 text-sm text-secondary">{fmtTimeShort(req.submittedAt)}</dd>
            </div>
          </dl>
          {req.feedback && (
            <div className="mt-3 rounded-xl bg-surface-raised p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Feedback / Notes</p>
              <p className="mt-1 text-sm text-secondary">{req.feedback}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main workspace ────────────────────────────────────────────────────────────
export function CRMRequestsWorkspace() {
  const { employeeId: ME_ID } = useIdentity();
  const [today] = useState(todayISO);
  const [allRequests, setAllRequests] = useState<CRMRequest[]>([]);
  const [target, setTarget] = useState(3);
  const [showModal, setShowModal] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    function refresh() {
      const all = loadCRMRequests().filter(r => r.employeeId === ME_ID);
      setAllRequests(all.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)));
      setTarget(loadCRMTaskConfig().requestsTarget);
      setReady(true);
    }
    refresh();
    return onCRMChanged(refresh);
  }, [ME_ID]);

  if (!ready) return null;

  const todayRequests = allRequests.filter(r => r.date === today);
  const pastRequests  = allRequests.filter(r => r.date !== today);
  const pct = Math.min(100, Math.round((todayRequests.length / target) * 100));
  const onTarget = todayRequests.length >= target;

  const byDate = pastRequests.reduce<Record<string, CRMRequest[]>>((acc, r) => {
    (acc[r.date] ||= []).push(r);
    return acc;
  }, {});
  const pastDates = Object.keys(byDate).sort((a, b) => b.localeCompare(a));

  return (
    <div className="pb-10">
      <PageHeader
        title="Client Requests"
        description={fmtWeekdayDate(today)}
        actions={<Button onClick={() => setShowModal(true)}><Plus className="h-4 w-4" /> New Request</Button>}
      />

      {/* Stats */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-surface-card p-5 sm:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Today&apos;s requests</p>
              <p className="mt-1 text-3xl font-semibold text-primary">
                {todayRequests.length}<span className="text-lg font-normal text-muted">/{target}</span>
              </p>
            </div>
            <span className={`grid h-12 w-12 place-items-center rounded-xl ${onTarget ? "bg-success-50 text-success-600 dark:bg-success-950/40 dark:text-success-400" : "bg-brand-50 text-brand-700 dark:bg-brand-900 dark:text-brand-300"}`}>
              <TrendingUp className="h-6 w-6" />
            </span>
          </div>
          <div className="mt-4">
            <div className="mb-1.5 flex justify-between text-xs text-muted">
              <span>{onTarget ? "Target reached!" : `${target - todayRequests.length} more to hit target`}</span>
              <span>{pct}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-brand-50 dark:bg-slate-800">
              <div className={`h-full rounded-full transition-all duration-700 ${onTarget ? "bg-success-500" : "bg-brand-700"}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-surface-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Total requests</p>
          <p className="mt-1 text-3xl font-semibold text-primary">{allRequests.length}</p>
          <div className="mt-3">
            <Badge tone={onTarget ? "success" : todayRequests.length > 0 ? "warning" : "default"}>
              {onTarget ? "On target" : todayRequests.length > 0 ? "In progress" : "Not started"}
            </Badge>
          </div>
        </div>
      </div>

      {/* Today's requests */}
      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-muted">
            Today&apos;s Requests
            <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700 dark:bg-brand-900 dark:text-brand-300">{todayRequests.length}/{target}</span>
          </h2>
          <button onClick={() => setShowModal(true)} className="flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
            <Plus className="h-3 w-3" /> New
          </button>
        </div>

        {todayRequests.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface-card px-6 py-12 text-center">
            <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-900 dark:text-brand-300">
              <Users className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-secondary">No requests submitted yet today</p>
            <p className="mt-1 text-xs text-muted">Target: {target} per day</p>
            <Button className="mt-4" onClick={() => setShowModal(true)}><Plus className="h-4 w-4" /> Submit First Request</Button>
          </div>
        ) : (
          <div className="space-y-3">
            {todayRequests.map((r, i) => <RequestCard key={r.id} req={r} index={i} />)}
            {todayRequests.length < target && (
              <button onClick={() => setShowModal(true)} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border py-3.5 text-sm font-semibold text-brand-700 transition hover:border-brand-700 hover:bg-brand-25 dark:text-brand-300">
                <Plus className="h-4 w-4" /> Add another request
              </button>
            )}
          </div>
        )}
      </section>

      {/* Past requests */}
      {pastDates.length > 0 && (
        <section>
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-[0.14em] text-muted">History</h2>
          <div className="space-y-6">
            {pastDates.map(date => (
              <div key={date}>
                <div className="mb-2 flex items-center gap-3">
                  <p className="text-sm font-semibold text-secondary">{fmtWeekdayDate(date)}</p>
                  <div className="flex-1 border-t border-border" />
                  <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700 dark:bg-brand-900 dark:text-brand-300">
                    {byDate[date].length} request{byDate[date].length !== 1 ? "s" : ""}
                  </span>
                </div>
                <div className="space-y-3">
                  {byDate[date].map((r, i) => <RequestCard key={r.id} req={r} index={i} />)}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Dialog */}
      <Dialog open={showModal} onOpenChange={open => { if (!open) setShowModal(false); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>New Client Request</DialogTitle>
          </DialogHeader>
          <RequestForm date={today} onClose={() => setShowModal(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
