"use client";

import { useEffect, useState } from "react";
import { loadRequests, onSuppliesChanged, supplyExpenses } from "@/lib/office-supplies-store";
import { localDateISO } from "@/lib/format";

// ── Office Supplies Expenses ──────────────────────────────────────────────────
export function SuppliesExpenseSection() {
  const now = new Date();
  const [, setTick] = useState(0);

  useEffect(() => {
    return onSuppliesChanged(() => setTick(t => t + 1));
  }, []);

  const y = now.getFullYear();
  const m = now.getMonth();

  // Day range
  const todayISO = localDateISO(now);
  // Month range
  const monthStart = `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const monthEnd = `${y}-${String(m + 1).padStart(2, "0")}-${String(new Date(y, m + 1, 0).getDate()).padStart(2, "0")}`;
  // Quarter range
  const qIdx = Math.floor(m / 3);
  const qStart = `${y}-${String(qIdx * 3 + 1).padStart(2, "0")}-01`;
  const qEndMonth = qIdx * 3 + 3;
  const qEnd = `${y}-${String(qEndMonth).padStart(2, "0")}-${String(new Date(y, qEndMonth, 0).getDate()).padStart(2, "0")}`;
  // Year range
  const yearStart = `${y}-01-01`;
  const yearEnd = `${y}-12-31`;

  const tiles = [
    { label: "Today", value: supplyExpenses(todayISO, todayISO) },
    { label: `${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][m]} ${y}`, value: supplyExpenses(monthStart, monthEnd) },
    { label: `Q${qIdx + 1} ${y}`, value: supplyExpenses(qStart, qEnd) },
    { label: `Year ${y}`, value: supplyExpenses(yearStart, yearEnd) },
  ];

  const recentDone = loadRequests().filter(r => r.status === "Done" && r.cost != null).slice(0, 5);

  return (
    <div className="rounded-2xl border border-brand-100 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="p-5 space-y-5">
        {/* Period tiles */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tiles.map(({ label, value }) => (
            <div key={label} className="rounded-xl border border-brand-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-4 py-3">
              <p className="text-xs font-semibold text-slate-400 dark:text-slate-500">{label}</p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                {value > 0 ? value.toLocaleString() : "—"}
                {value > 0 && <span className="ml-1 text-xs font-semibold text-slate-400">EGP</span>}
              </p>
            </div>
          ))}
        </div>
        {/* Recent fulfilled */}
        {recentDone.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Recent fulfilled requests</p>
            <div className="divide-y divide-brand-100 dark:divide-slate-700 rounded-xl border border-brand-100 dark:border-slate-700 overflow-hidden">
              {recentDone.map(r => (
                <div key={r.id} className="flex items-center justify-between px-4 py-2.5 bg-white dark:bg-slate-900">
                  <div>
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">{r.employeeName}</span>
                    <span className="ml-2 text-xs text-slate-400">{r.items.map(i => i.name).join(", ")}</span>
                  </div>
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{r.cost!.toLocaleString()} EGP</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {recentDone.length === 0 && (
          <p className="text-sm text-slate-400 text-center py-4">No fulfilled supply requests with costs yet.</p>
        )}
      </div>
    </div>
  );
}
