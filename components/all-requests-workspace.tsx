"use client";

import { useEffect, useState } from "react";
import { Eye, X, Calendar, Clock, User, Phone, Tag, Wallet, FileText } from "lucide-react";

function WAIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
    </svg>
  );
}
import { Badge } from "@/components/ui/badge";
import { loadCRMRequests, onCRMChanged, type CRMRequest } from "@/lib/crm-store";
import { employees } from "@/lib/mock-data";

const SALES_EMPLOYEES = employees.filter(e => e.department === "Sales");

function fmtDate(iso: string) {
  return new Date(`${iso}T00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtTime(iso: string) {
  try { return new Date(iso).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" }); } catch { return iso; }
}

export function AllRequestsWorkspace() {
  const [requests, setRequests] = useState<CRMRequest[]>([]);
  const [empFilter, setEmpFilter] = useState("all");
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<CRMRequest | null>(null);

  useEffect(() => {
    function refresh() { setRequests(loadCRMRequests()); }
    refresh();
    setReady(true);
    return onCRMChanged(refresh);
  }, []);

  if (!ready) return null;

  const filtered = empFilter === "all"
    ? requests
    : requests.filter(r => r.employeeId === empFilter);

  const sorted = [...filtered].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  return (
    <div className="space-y-6 px-4 py-8">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <p className="text-xs font-bold uppercase tracking-wider text-[#0B4F4B]">Management</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">All Client Requests</h1>
        <p className="text-sm text-slate-500">Every client request submitted across all sales agents.</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={empFilter}
          onChange={e => setEmpFilter(e.target.value)}
          className="rounded-xl border border-[#DCE9E6] bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#0B4F4B] focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="all">All agents</option>
          {SALES_EMPLOYEES.map(e => (
            <option key={e.id} value={e.id}>{e.name}</option>
          ))}
        </select>
        <span className="ml-auto text-sm text-slate-500">
          {sorted.length} record{sorted.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Table */}
      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE9E6] bg-[#F5F8F7] px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-800">
          <p className="text-slate-500">No client requests found.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#DCE9E6] dark:border-slate-700">
          <table className="w-full min-w-[800px] text-sm">
            <thead>
              <tr className="border-b border-[#DCE9E6] bg-[#F5F8F7] text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Agent</th>
                <th className="px-4 py-3 text-left">Client Name</th>
                <th className="px-4 py-3 text-left">Phone</th>
                <th className="px-4 py-3 text-left">Lead Source</th>
                <th className="px-4 py-3 text-left">Budget</th>
                <th className="px-4 py-3 text-left">Submitted</th>
                <th className="px-4 py-3 text-left">Feedback</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((r, i) => (
                <tr
                  key={r.id}
                  onClick={() => setSelected(r)}
                  className={`cursor-pointer border-b border-[#DCE9E6] transition last:border-0 hover:bg-[#F5F8F7] dark:border-slate-700 dark:hover:bg-slate-800/60 ${i % 2 === 0 ? "bg-white dark:bg-slate-900" : "bg-[#FAFCFB] dark:bg-slate-900/60"}`}
                >
                  <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">{fmtDate(r.date)}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">{r.employeeName}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{r.clientName}</td>
                  <td className="px-4 py-3 whitespace-nowrap" onClick={e => e.stopPropagation()}>
                    {r.clientNumber ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-slate-500 dark:text-slate-400">{r.clientNumber}</span>
                        <a href={`tel:${r.clientNumber}`}
                          className="grid h-6 w-6 place-items-center rounded-full bg-[#E8F3F1] text-[#0B4F4B] transition hover:bg-[#DCE9E6] dark:bg-[#133E3C] dark:text-[#8FD4C6]">
                          <Phone className="h-3 w-3" />
                        </a>
                        <a href={`https://wa.me/${r.clientNumber.replace(/\D/g,"")}`} target="_blank" rel="noreferrer"
                          className="grid h-6 w-6 place-items-center rounded-full bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400">
                          <WAIcon />
                        </a>
                      </div>
                    ) : <span className="text-slate-300">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone="default">{r.leadSource}</Badge>
                  </td>
                  <td className="px-4 py-3 font-semibold text-[#0B4F4B] dark:text-[#8FD4C6] whitespace-nowrap">{r.budget || "—"}</td>
                  <td className="px-4 py-3 text-slate-400 whitespace-nowrap">{fmtTime(r.submittedAt)}</td>
                  <td className="px-4 py-3 max-w-xs text-slate-500 dark:text-slate-400">
                    <span className="line-clamp-2">{r.feedback || "—"}</span>
                  </td>
                  <td className="px-4 py-3 text-right" onClick={e => e.stopPropagation()}>
                    <button onClick={() => setSelected(r)} title="View details"
                      className="rounded p-1.5 text-slate-400 hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-[#8FD4C6]">
                      <Eye className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && <RequestDetailsModal req={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function RequestDetailsModal({ req, onClose }: { req: CRMRequest; onClose: () => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between border-b border-[#DCE9E6] p-5 dark:border-slate-700">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#0B4F4B] dark:text-[#8FD4C6]">Client Request</p>
            <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{req.clientName}</h2>
            <p className="text-xs text-slate-500">{req.clientNumber || "No phone"}</p>
          </div>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <Field icon={Calendar} label="Date">{fmtDate(req.date)}</Field>
            <Field icon={User} label="Agent">{req.employeeName}</Field>
            <Field icon={Phone} label="Phone">{req.clientNumber || "—"}</Field>
            <Field icon={Tag} label="Lead Source">{req.leadSource}</Field>
            <Field icon={Wallet} label="Budget">{req.budget || "—"}</Field>
            <Field icon={Clock} label="Submitted">{fmtTime(req.submittedAt)}</Field>
            {req.feedback && <Field icon={FileText} label="Feedback" wide>{req.feedback}</Field>}
          </dl>
        </div>
      </div>
    </div>
  );
}

function Field({ icon: Icon, label, children, wide }: { icon: React.ElementType; label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <dt className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        <Icon className="h-3 w-3" />
        {label}
      </dt>
      <dd className="text-slate-800 dark:text-slate-100">{children}</dd>
    </div>
  );
}
