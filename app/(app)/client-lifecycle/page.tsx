"use client";

import { useEffect, useState } from "react";
import { DealsWorkspace } from "@/components/deals-workspace";
import { AllRequestsWorkspace } from "@/components/all-requests-workspace";
import { AllMeetingsWorkspace } from "@/components/all-meetings-workspace";
import { SalesTargetWorkspace } from "@/components/sales-target-workspace";

type Tab = "deals" | "requests" | "meetings" | "targets";

const TABS: { key: Tab; label: string }[] = [
  { key: "requests", label: "All Requests" },
  { key: "meetings", label: "All Meetings" },
  { key: "deals",    label: "All Deals" },
  { key: "targets",  label: "Sales Target & Commissions" },
];

export default function ClientLifecyclePage() {
  const [tab, setTab] = useState<Tab>("requests");

  // Deep-link support (?tab=requests|meetings|deals|targets), used by legacy-route redirects.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("tab");
    if (q && TABS.some(t => t.key === q)) setTab(q as Tab);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-950 dark:text-white">Client Lifecycle</h1>
        <p className="mt-1 text-sm text-slate-500">Deals, requests, meetings, and sales targets.</p>
      </div>

      <div className="flex gap-1 w-fit rounded-xl border border-[#DCE9E6] bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.key
                ? "bg-[#0B4F4B] text-white shadow-sm"
                : "text-slate-600 hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:text-slate-400 dark:hover:bg-[#133E3C]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "deals"    && <DealsWorkspace />}
      {tab === "requests" && <AllRequestsWorkspace />}
      {tab === "meetings" && <AllMeetingsWorkspace />}
      {tab === "targets"  && <SalesTargetWorkspace />}
    </div>
  );
}
