"use client";

import { todayISO } from "@/lib/format";
import { CATEGORY_PILL } from "@/lib/category-palette";
import { useEffect, useState } from "react";
import { Activity, Clock, Download, Filter, Search, Shield, Users } from "lucide-react";
import { loadAuditLog, type AuditEntry, type AuditCategory } from "@/lib/audit-log";

// ── Audit Trail Tab ───────────────────────────────────────────────────────────

export function AuditTrailTab() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [category, setCategory] = useState<AuditCategory | "all">("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [limit, setLimit] = useState(100);

  function reload() {
    setEntries(loadAuditLog({
      category: category === "all" ? undefined : category,
      search: search.trim() || undefined,
      from: dateFrom || undefined,
      to: dateTo || undefined,
    }));
    setLimit(100);
  }

  useEffect(() => { reload(); }, [category, search, dateFrom, dateTo]); // eslint-disable-line react-hooks/exhaustive-deps

  const now = Date.now();
  const todayCount = entries.filter(e => now - new Date(e.at).getTime() < 86_400_000).length;
  const failedLogins = entries.filter(e => e.action === "login_failed" && now - new Date(e.at).getTime() < 7 * 86_400_000).length;
  const hrActions = entries.filter(e => ["leave_approved","leave_declined","excuse_approved","excuse_declined","outside_meeting_approved","outside_meeting_declined"].includes(e.action)).length;

  const catMeta: Record<AuditCategory, { label: string; cls: string }> = {
    auth:        { label: "Security",    cls: CATEGORY_PILL.slate },
    hr:          { label: "HR",          cls: CATEGORY_PILL.green },
    recruitment: { label: "Recruitment", cls: CATEGORY_PILL.orange },
    admin:       { label: "Admin",       cls: CATEGORY_PILL.blue },
    crm:         { label: "CRM",         cls: CATEGORY_PILL.amber },
    leads:       { label: "Leads",       cls: CATEGORY_PILL.cyan },
    documents:   { label: "Docs",        cls: CATEGORY_PILL.teal },
  };

  function descTone(e: AuditEntry): string {
    if (e.action === "login_failed" || e.action.includes("declined") || e.action.includes("rejected") || e.action === "employee_deleted") return "text-rose-600 dark:text-rose-400";
    if (e.action === "login_success" || e.action.includes("approved") || e.action.includes("accepted") || e.action === "employee_created" || e.action === "employee_onboarded") return "text-emerald-600 dark:text-emerald-400";
    return "text-slate-800 dark:text-slate-100";
  }

  function exportCSV() {
    const hdr = ["Timestamp","Category","Event","Actor","Subject","Details"];
    const rows = entries.map(e => [
      new Date(e.at).toLocaleString(), e.category, e.description,
      e.actorName ?? "", e.subjectName ?? "", e.details ?? "",
    ]);
    const csv = [hdr, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g,'""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `audit-log-${todayISO()}.csv`;
    a.click(); URL.revokeObjectURL(url);
  }

  const shown = entries.slice(0, limit);

  return (
    <div className="space-y-5">
      {/* Stats tiles */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Total events", value: entries.length, icon: Activity, cls: "text-brand-700 dark:text-brand-300" },
          { label: "Events today", value: todayCount, icon: Clock, cls: "text-blue-600 dark:text-blue-400" },
          { label: "Failed logins (7d)", value: failedLogins, icon: Shield, cls: "text-rose-600 dark:text-rose-400" },
          { label: "HR decisions", value: hrActions, icon: Users, cls: "text-emerald-600 dark:text-emerald-400" },
        ].map(({ label, value, icon: Icon, cls }) => (
          <div key={label} className="rounded-2xl border border-brand-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-1 flex items-center gap-2">
              <Icon className={`h-4 w-4 ${cls}`} />
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
            </div>
            <p className={`text-2xl font-bold ${cls}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-brand-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          <Filter className="h-4 w-4 shrink-0 text-slate-400" />

          <select value={category} onChange={e => setCategory(e.target.value as AuditCategory | "all")}
            className="rounded-xl border border-brand-100 bg-transparent px-3 py-1.5 text-sm text-slate-700 outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <option value="all">All categories</option>
            {(Object.keys(catMeta) as AuditCategory[]).map(c => (
              <option key={c} value={c}>{catMeta[c].label}</option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Actor or subject…"
              className="w-48 rounded-xl border border-brand-100 bg-transparent py-1.5 pl-7 pr-3 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </div>

          <div className="flex items-center gap-1.5">
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
              className="rounded-xl border border-brand-100 bg-transparent px-2.5 py-1.5 text-sm text-slate-700 outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200" />
            <span className="text-xs text-slate-400">to</span>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
              className="rounded-xl border border-brand-100 bg-transparent px-2.5 py-1.5 text-sm text-slate-700 outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200" />
          </div>

          {(category !== "all" || search || dateFrom || dateTo) && (
            <button onClick={() => { setCategory("all"); setSearch(""); setDateFrom(""); setDateTo(""); }}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-500 hover:border-slate-300 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 transition">
              Clear
            </button>
          )}

          <div className="ml-auto flex items-center gap-2">
            <span className="text-xs text-slate-400">{entries.length} event{entries.length !== 1 ? "s" : ""}</span>
            <button onClick={exportCSV}
              className="flex items-center gap-1.5 rounded-xl border border-brand-100 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50 dark:border-slate-700 dark:text-brand-300 dark:hover:bg-brand-800 transition">
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-brand-100 dark:border-slate-800">
        {entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
            <Activity className="h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="text-sm text-slate-400">No events recorded yet.</p>
            <p className="text-xs text-slate-300 dark:text-slate-600">Events appear as users sign in, HR makes decisions, and admin actions are taken.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-brand-100 bg-brand-50 dark:border-slate-800 dark:bg-slate-900">
                  <tr>
                    {["Timestamp", "Category", "Event", "Actor", "Subject / Details"].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-100 bg-white dark:divide-slate-800 dark:bg-slate-950">
                  {shown.map(e => (
                    <tr key={e.id} className="hover:bg-brand-50 dark:hover:bg-slate-900 transition">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400">
                        {new Date(e.at).toLocaleString("en", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${catMeta[e.category as AuditCategory]?.cls ?? "bg-slate-100 text-slate-600"}`}>
                          {catMeta[e.category as AuditCategory]?.label ?? e.category}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className={`font-medium ${descTone(e)}`}>{e.description}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">{e.actorName ?? "—"}</td>
                      <td className="px-4 py-3">
                        {e.subjectName && <p className="text-xs font-medium text-slate-700 dark:text-slate-200">{e.subjectName}</p>}
                        {e.details && <p className="mt-0.5 text-[11px] text-slate-400">{e.details}</p>}
                        {!e.subjectName && !e.details && <span className="text-slate-300 dark:text-slate-600">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {entries.length > limit && (
              <div className="border-t border-brand-100 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-950">
                <button onClick={() => setLimit(l => l + 100)}
                  className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">
                  Load more ({entries.length - limit} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
