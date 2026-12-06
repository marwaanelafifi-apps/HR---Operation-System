"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle, Check, Clock3, Inbox, Package, PackageCheck,
  Plus, Trash2, X, XCircle, Zap,
} from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { hasPermission } from "@/lib/permissions-store";
import {
  loadRequests, submitRequest, updateRequestStatus, deleteRequest,
  onSuppliesChanged,
  type OfficeSupplyRequest, type SupplyItem, type SupplyStatus,
} from "@/lib/office-supplies-store";
import { InlineConfirm } from "@/components/ui/inline-confirm";

// ── Status badge ─────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const cls =
    status === "New"         ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300" :
    status === "In Progress" ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300" :
    status === "Done"        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" :
                               "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300";
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${cls}`}>{status}</span>;
}

// ── Request form modal ───────────────────────────────────────────────────────
function RequestForm({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const identity = useIdentity();
  const [items, setItems] = useState<SupplyItem[]>([{ name: "", quantity: "1", notes: "" }]);
  const [urgency, setUrgency] = useState<"Normal" | "Urgent">("Normal");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");

  function addItem() { setItems(p => [...p, { name: "", quantity: "1", notes: "" }]); }
  function removeItem(i: number) { setItems(p => p.filter((_, idx) => idx !== i)); }
  function updateItem(i: number, field: keyof SupplyItem, val: string) {
    setItems(p => p.map((item, idx) => idx === i ? { ...item, [field]: val } : item));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const filled = items.filter(it => it.name.trim());
    if (!filled.length) { setErr("Please add at least one item."); return; }
    setSubmitting(true);
    submitRequest(identity.employeeId, identity.employeeName, identity.employeeRole, filled, urgency);
    setTimeout(() => { setSubmitting(false); onDone(); }, 400);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl dark:bg-slate-900 overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between bg-[#0B4F4B] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Package className="h-5 w-5 text-white/80" />
            <h2 className="text-base font-bold text-white">Request Office Supplies</h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-white/60 hover:text-white hover:bg-white/10 transition"><X className="h-4 w-4" /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          <div className="flex gap-2">
            {(["Normal", "Urgent"] as const).map(u => (
              <button key={u} type="button" onClick={() => setUrgency(u)}
                className={`flex items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                  urgency === u
                    ? u === "Urgent"
                      ? "border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-900/20 dark:text-rose-300"
                      : "border-[#0B4F4B] bg-[#E8F3F1] text-[#0B4F4B] dark:bg-[#133E3C] dark:text-[#8FD4C6]"
                    : "border-slate-200 text-slate-500 hover:border-slate-300 dark:border-slate-700 dark:text-slate-400"
                }`}>
                {u === "Urgent" && <Zap className="h-3.5 w-3.5" />}
                {u}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Items needed</p>
            {items.map((item, i) => (
              <div key={i} className="rounded-xl border border-[#DCE9E6] dark:border-slate-700 p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <input value={item.name} onChange={e => updateItem(i, "name", e.target.value)} placeholder="Item name *"
                    className="flex-1 rounded-lg border border-[#DCE9E6] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0B4F4B] focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/20" />
                  <input value={item.quantity} onChange={e => updateItem(i, "quantity", e.target.value)} placeholder="Qty"
                    className="w-20 rounded-lg border border-[#DCE9E6] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0B4F4B] focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/20" />
                  {items.length > 1 && (
                    <button type="button" onClick={() => removeItem(i)} className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition">
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <input value={item.notes} onChange={e => updateItem(i, "notes", e.target.value)} placeholder="Notes / specs (optional)"
                  className="w-full rounded-lg border border-[#DCE9E6] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0B4F4B] focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/20" />
              </div>
            ))}
            <button type="button" onClick={addItem} className="flex items-center gap-1.5 text-sm font-semibold text-[#0B4F4B] dark:text-[#8FD4C6] hover:underline">
              <Plus className="h-4 w-4" /> Add another item
            </button>
          </div>

          {err && <p className="flex items-center gap-1.5 text-sm text-rose-600"><AlertCircle className="h-4 w-4 shrink-0" />{err}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">Cancel</button>
            <button type="submit" disabled={submitting}
              className="flex items-center gap-1.5 rounded-xl bg-[#0B4F4B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#063C39] transition disabled:opacity-60">
              {submitting ? "Submitting…" : <><Check className="h-4 w-4" /> Submit Request</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Inline row with status buttons ───────────────────────────────────────────
function SupplyRow({ req, canViewAll, canManage, canViewCost, updaterId, updaterName, onDelete }: {
  req: OfficeSupplyRequest;
  canViewAll: boolean;
  canManage: boolean;
  canViewCost: boolean;
  updaterId: string;
  updaterName: string;
  onDelete: (id: string) => void;
}) {
  const [showCost, setShowCost] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [cost, setCost] = useState(req.cost != null ? String(req.cost) : "");

  function pickStatus(s: SupplyStatus) {
    if (s === "Done") {
      setShowCost(true);
      return;
    }
    updateRequestStatus(req.id, s, req.adminNote, updaterId, updaterName);
  }

  function confirmDone() {
    const costNum = cost.trim() ? parseFloat(cost) : undefined;
    updateRequestStatus(req.id, "Done", req.adminNote, updaterId, updaterName, isNaN(costNum ?? NaN) ? undefined : costNum);
    setShowCost(false);
  }

  const statuses: SupplyStatus[] = ["New", "In Progress", "Done", "Cancelled"];

  return (
    <>
      <tr className="group transition hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
        {canViewAll && (
          <td className="px-4 py-3">
            <p className="font-semibold text-slate-900 dark:text-white">{req.employeeName}</p>
            <p className="text-[11px] text-slate-400">{req.employeeRole}</p>
          </td>
        )}
        <td className="px-4 py-3">
          <p className="text-slate-800 dark:text-slate-200 truncate max-w-[220px]">
            {req.items.map(i => i.name).join(", ")}
          </p>
          <p className="text-[11px] text-slate-400">{req.items.length} item{req.items.length !== 1 ? "s" : ""}</p>
        </td>
        <td className="px-4 py-3">
          {req.urgency === "Urgent" ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-600 dark:border-rose-800 dark:bg-rose-900/20 dark:text-rose-400">
              <Zap className="h-2.5 w-2.5" /> Urgent
            </span>
          ) : (
            <span className="text-xs text-slate-400">Normal</span>
          )}
        </td>
        <td className="px-4 py-3">
          {canManage ? (
            <select
              value={req.status}
              onChange={e => pickStatus(e.target.value as SupplyStatus)}
              className="rounded-lg border border-[#DCE9E6] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:border-[#0B4F4B] focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/20 cursor-pointer appearance-auto"
            >
              {statuses.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          ) : (
            <StatusBadge status={req.status} />
          )}
        </td>
        <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">
          {fmtTs(req.createdAt)}
        </td>
        {canViewCost && (
          <td className="px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
            {req.cost != null ? `${req.cost.toLocaleString()} EGP` : <span className="text-xs text-slate-300 dark:text-slate-600">—</span>}
          </td>
        )}
        {!canViewCost && (
          <td className="px-4 py-3 text-xs text-slate-500 max-w-[180px] truncate">
            {req.adminNote || <span className="text-slate-300 dark:text-slate-600">—</span>}
          </td>
        )}
        {canManage && (
          <td className="px-4 py-3 text-right">
            <button onClick={() => setConfirmDelete(true)} title="Remove request"
              className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </td>
        )}
      </tr>

      {confirmDelete && (
        <tr>
          <td colSpan={99} className="px-4 py-3">
            <InlineConfirm
              message="Remove this request?"
              confirmLabel="Remove"
              onConfirm={() => { setConfirmDelete(false); onDelete(req.id); }}
              onCancel={() => setConfirmDelete(false)}
            />
          </td>
        </tr>
      )}

      {/* Cost popup when marking Done */}
      {showCost && (
        <tr>
          <td colSpan={99} className="px-4 py-3 bg-emerald-50/50 dark:bg-emerald-900/10">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Cost (EGP)</span>
              <div className="relative">
                <input type="number" min="0" step="0.01" value={cost} onChange={e => setCost(e.target.value)} placeholder="0.00" autoFocus
                  className="w-36 rounded-lg border border-[#DCE9E6] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 pr-12 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#0B4F4B] focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/20" />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-slate-400">EGP</span>
              </div>
              <button onClick={confirmDone}
                className="flex items-center gap-1.5 rounded-lg bg-[#0B4F4B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#063C39] transition">
                <Check className="h-3 w-3" /> Confirm
              </button>
              <button onClick={() => setShowCost(false)}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 transition">
                Cancel
              </button>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// ── Empty state ──────────────────────────────────────────────────────────────
function EmptyState({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#F5F8F7] dark:bg-slate-800">
        <Check className="h-5 w-5 text-[#0B4F4B]/30 dark:text-[#8FD4C6]/30" />
      </div>
      <p className="text-sm text-slate-400">{label}</p>
    </div>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────────
function fmtTs(iso: string) {
  try { return new Date(iso).toLocaleString("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  catch { return iso; }
}

// ── Main workspace ───────────────────────────────────────────────────────────
type KindFilter = "all" | "New" | "In Progress" | "Done" | "Cancelled";

export function OfficeSuppliesWorkspace() {
  const identity = useIdentity();
  const canViewAll  = hasPermission(identity.employeeRole, "supplies_view_all");
  const canManage   = hasPermission(identity.employeeRole, "supplies_manage");
  const canViewCost = hasPermission(identity.employeeRole, "supplies_view_cost");

  const [requests, setRequests] = useState<OfficeSupplyRequest[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [kind, setKind] = useState<KindFilter>("all");
  const [showAll, setShowAll] = useState(false);

  function refresh() { setRequests(loadRequests()); }

  useEffect(() => {
    refresh();
    return onSuppliesChanged(refresh);
  }, []);

  function handleDelete(id: string) {
    deleteRequest(id);
  }

  const mine = requests.filter(r => r.employeeId === identity.employeeId);
  const baseReqs = canViewAll ? requests : mine;
  const filtered = baseReqs
    .filter(r => kind === "all" || r.status === kind)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const displayed = showAll ? filtered : filtered.slice(0, 20);

  const counts: Record<string, number> = {};
  for (const r of baseReqs) counts[r.status] = (counts[r.status] ?? 0) + 1;

  const KIND_TABS: { key: KindFilter; label: string; icon: typeof Inbox; count: number }[] = [
    { key: "all",         label: "All",         icon: Inbox,        count: baseReqs.length },
    { key: "New",         label: "New",         icon: Package,      count: counts["New"] ?? 0 },
    { key: "In Progress", label: "In Progress", icon: Clock3,       count: counts["In Progress"] ?? 0 },
    { key: "Done",        label: "Done",        icon: PackageCheck,  count: counts["Done"] ?? 0 },
    { key: "Cancelled",   label: "Cancelled",   icon: XCircle,      count: counts["Cancelled"] ?? 0 },
  ];

  return (
    <div>
      {/* Sub-tab strip — matches HR Approvals style */}
      <div className="mb-6 flex flex-wrap gap-2">
        {KIND_TABS.map(({ key, label, icon: Icon, count }) => (
          <button key={key} onClick={() => setKind(key)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${kind === key ? "bg-[#0B4F4B] text-white shadow-sm" : "border border-[#DCE9E6] text-slate-500 hover:border-[#0B4F4B] hover:text-[#0B4F4B] dark:border-slate-700 dark:text-slate-400"}`}>
            <Icon className="h-3.5 w-3.5" />
            {label}
            {count > 0 && (
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${kind === key ? "bg-white/20 text-white" : "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"}`}>{count}</span>
            )}
          </button>
        ))}
        <div className="flex-1" />
        <div className="flex items-center gap-2">
          {filtered.length > 20 && (
            <button onClick={() => setShowAll(p => !p)} className="text-xs font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
              {showAll ? "Show recent" : "Show all"}
            </button>
          )}
          <button onClick={() => setShowForm(true)}
            className="flex items-center gap-2 rounded-xl bg-[#0B4F4B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#063C39] transition shadow-sm">
            <Plus className="h-4 w-4" /> New Request
          </button>
        </div>
      </div>

      {/* Table */}
      {displayed.length === 0 ? (
        <EmptyState label={kind === "all" ? "No supply requests yet" : `No ${kind.toLowerCase()} requests`} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900 shadow-sm">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#DCE9E6] dark:border-slate-800 bg-[#F5F8F7] dark:bg-slate-800/50">
                {canViewAll && <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Employee</th>}
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Items</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Urgency</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Status</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Submitted</th>
                {canViewCost && <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Cost</th>}
                {!canViewCost && <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Admin Note</th>}
                {canManage && <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-400 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
              {displayed.map(req => (
                <SupplyRow key={req.id} req={req} canViewAll={canViewAll} canManage={canManage} canViewCost={canViewCost}
                  updaterId={identity.employeeId} updaterName={identity.employeeName} onDelete={handleDelete} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modals */}
      {showForm && <RequestForm onClose={() => setShowForm(false)} onDone={() => setShowForm(false)} />}
    </div>
  );
}
