"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DealsWorkspace } from "@/components/deals-workspace";
import { AllRequestsWorkspace } from "@/components/all-requests-workspace";
import { AllMeetingsWorkspace } from "@/components/all-meetings-workspace";
import { SalesTargetWorkspace } from "@/components/sales-target-workspace";
import { PageHeader } from "@/components/ui/page-header";

type Tab = "deals" | "requests" | "meetings" | "targets";

const TABS: { key: Tab; label: string }[] = [
  { key: "requests", label: "All Requests" },
  { key: "meetings", label: "All Meetings" },
  { key: "deals",    label: "All Deals" },
  { key: "targets",  label: "Sales Target & Commissions" },
];

export default function ClientLifecyclePage() {
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => {
    const q = searchParams.get("tab");
    return (q && TABS.some(t => t.key === q)) ? q as Tab : "requests";
  });

  // Keep in sync if URL param changes after mount (legacy-route redirects).
  useEffect(() => {
    const q = searchParams.get("tab");
    if (q && TABS.some(t => t.key === q)) setTab(q as Tab);
  }, [searchParams]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Client Lifecycle"
        description="Deals, requests, meetings, and sales targets."
      />

      <div className="flex w-full gap-1 overflow-x-auto rounded-2xl border border-border bg-surface-card p-1 sm:w-fit">
        {TABS.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === t.key
                ? "bg-brand-700 text-white"
                : "text-secondary hover:text-brand-700"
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
