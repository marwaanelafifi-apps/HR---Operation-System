"use client";

import { useState } from "react";
import { Package, Users } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { hasPermission } from "@/lib/permissions-store";
import { AttendanceSection } from "./attendance-section";
import { SuppliesExpenseSection } from "./supplies-expenses";

// ── Tab definitions ──────────────────────────────────────────────────────────
type FinanceView = "attendance" | "supplies";

const FINANCE_TABS: { key: FinanceView; label: string; icon: typeof Users }[] = [
  { key: "attendance", label: "Employees Attendance", icon: Users },
  { key: "supplies",   label: "Office Supplies Expenses", icon: Package },
];

// ── Root component ────────────────────────────────────────────────────────────
export function FinanceWorkspace() {
  const { employeeRole } = useIdentity();
  // Team attendance is behind the Admin › Roles switch "View team attendance".
  const visibleTabs = FINANCE_TABS.filter(t => t.key !== "attendance" || hasPermission(employeeRole, "view_team_attendance"));
  const [requested, setTab] = useState<FinanceView>("attendance");
  const tab: FinanceView = visibleTabs.some(t => t.key === requested) ? requested : visibleTabs[0].key;

  return (
    <div className="space-y-6 pb-8">
      {/* Tab strip */}
      <div className="flex gap-2">
        {visibleTabs.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              tab === key
                ? "bg-brand-700 text-white shadow-sm"
                : "border border-brand-100 text-slate-500 hover:border-brand-700 hover:text-brand-700 dark:border-slate-700 dark:text-slate-400"
            }`}>
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      {tab === "attendance" && <AttendanceSection />}
      {tab === "supplies" && <SuppliesExpenseSection />}
    </div>
  );
}
