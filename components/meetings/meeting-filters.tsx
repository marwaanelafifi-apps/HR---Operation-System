"use client";

import { CalendarDays, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

export type Tab = "upcoming" | "pending" | "all";
export type StatusFilter = "all" | "needs_closure" | "approved" | "closed" | "declined" | "pending";

export function TabButton({ label, count, active, onClick }: { label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition sm:flex-initial ${active ? "bg-brand-700 text-white" : "text-slate-500 hover:text-brand-700 dark:text-slate-400"}`}
    >
      {label}
      <span className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold ${active ? "bg-white/20 text-white" : "bg-brand-50 text-brand-700 dark:bg-slate-800 dark:text-brand-300"}`}>{count}</span>
    </button>
  );
}

export function EmptyState({ tab, onNew }: { tab: Tab; onNew?: () => void }) {
  const copy = {
    upcoming: { title: "No upcoming meetings", body: "Approved client meetings for today and future dates will show up here." },
    pending: { title: "No pending requests", body: "Submitted meeting requests awaiting approval will appear here." },
    all: { title: "No meetings yet", body: "All your meeting records — approved, closed, and declined — appear here." },
  }[tab];
  return (
    <div className="rounded-3xl border border-dashed border-brand-100 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-50 dark:bg-brand-800">
        <CalendarDays className="h-7 w-7 text-brand-700 dark:text-brand-300" />
      </div>
      <h3 className="mt-4 text-lg font-semibold text-slate-950 dark:text-white">{copy.title}</h3>
      <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">{copy.body}</p>
      {onNew && (
        <Button onClick={onNew} className="mt-5 bg-brand-700 text-white hover:bg-brand-800">
          <Plus className="h-4 w-4" />Request a client meeting
        </Button>
      )}
    </div>
  );
}

// ─── Metric card ──────────────────────────────────────────────────────────────

export function Metric({ label, value, detail, tone }: { label: string; value: string; detail: string; tone: "emerald" | "amber" | "slate" }) {
  const color = { emerald: "bg-emerald-500", amber: "bg-amber-500", slate: "bg-slate-400" }[tone];
  return (
    <div className="rounded-2xl border border-brand-100 bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
        <span className={`h-2 w-2 rounded-full ${color}`} />{label}
      </div>
      <div className="mt-2 flex items-end justify-between">
        <p className="text-2xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">{value}</p>
        <p className="text-xs text-slate-400">{detail}</p>
      </div>
    </div>
  );
}
