"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Scale, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { PageHeader } from "@/components/ui/page-header";
import { onCRMChanged } from "@/lib/crm-store";
import { todayISO } from "@/lib/format";
import { useIdentity } from "@/components/identity-context";
import { MONTH_NAMES, useSalesEmployees } from "@/components/crm/performance/helpers";
import { type SummaryPeriod, type ViewMode } from "@/components/crm/performance/types";
import { DayPerfCard } from "@/components/crm/performance/day-detail";
import { MonthView } from "@/components/crm/performance/month-view";
import { AssignTaskModal } from "@/components/crm/performance/assign-task-modal";
import { AllMonthView, AllDayView } from "@/components/crm/performance/all-employees-view";
import { CompetitionSection } from "@/components/crm/performance/competition-section";
import { PerfSalesTargets } from "@/components/crm/performance/sales-targets";

export function CRMPerformanceWorkspace() {
  const SALES_EMPLOYEES = useSalesEmployees();
  const { employeeId: ME_ID } = useIdentity();
  const today = todayISO();
  const todayDate = new Date();

  const [ready, setReady] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState(SALES_EMPLOYEES[0]?.id ?? "");
  const [viewMode, setViewMode] = useState<ViewMode>("day");
  const [selectedDate, setSelectedDate] = useState(today);
  const [viewYear, setViewYear] = useState(todayDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(todayDate.getMonth());
  const [summaryPeriod, setSummaryPeriod] = useState<SummaryPeriod>("month");
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setReady(true);
    const unsub = onCRMChanged(() => setTick(t => t + 1));
    return unsub;
  }, []);

  void tick;
  if (!ready) return null;

  const selectedEmp = SALES_EMPLOYEES.find(e => e.id === selectedEmpId) ?? SALES_EMPLOYEES[0];

  function prevMonth() {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11); }
    else setViewMonth(m => m - 1);
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0); }
    else setViewMonth(m => m + 1);
  }

  return (
    <div className="pb-10">
      <PageHeader
        title="Team Performance"
        description="Review daily and monthly performance for each sales agent."
      />

      {/* Controls */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        {/* My Performance shortcut */}
        <button
          onClick={() => setSelectedEmpId(ME_ID)}
          className={`rounded-xl border px-4 py-2 text-sm font-semibold transition ${selectedEmpId === ME_ID ? "border-brand-700 bg-brand-700 text-white" : "border-border bg-surface-card text-link hover:border-brand-700"}`}
        >
          My Performance
        </button>

        {/* Employee selector */}
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-muted" />
          <select
            aria-label="Employee"
            value={selectedEmpId}
            onChange={e => setSelectedEmpId(e.target.value)}
            className="rounded-xl border border-border bg-surface-card px-4 py-2 text-sm font-medium text-primary focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/20"
          >
            <option value="all">All Employees</option>
            {SALES_EMPLOYEES.map(e => (
              <option key={e.id} value={e.id}>{e.name} — {e.role}</option>
            ))}
          </select>
        </div>

        {/* Day/Month tab */}
        <div className="flex gap-1 rounded-2xl border border-border bg-surface-card p-1">
          {(["day", "month"] as const).map(m => (
            <button key={m} onClick={() => setViewMode(m)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${viewMode === m ? "bg-brand-700 text-white" : "text-secondary hover:text-brand-700 dark:text-slate-400"}`}>
              {m.charAt(0).toUpperCase() + m.slice(1)}
            </button>
          ))}
        </div>

        {/* Date / month picker */}
        {viewMode === "day" ? (
          <DatePicker value={selectedDate} max={today} onChange={setSelectedDate} className="w-48" />
        ) : (
          <>
            {/* Month navigator */}
            <div className="flex items-center gap-1 rounded-2xl border border-border bg-surface-card p-1">
              <button onClick={prevMonth} className="rounded-xl p-2 text-secondary transition hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-slate-800"><ChevronLeft className="h-4 w-4" /></button>
              <span className="min-w-32 text-center text-sm font-semibold text-primary">{MONTH_NAMES[viewMonth]} {viewYear}</span>
              <button onClick={nextMonth} className="rounded-xl p-2 text-secondary transition hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-slate-800"><ChevronRight className="h-4 w-4" /></button>
            </div>
            {/* Summary period tabs — flex-wrap prevents horizontal scroll on mobile */}
            <div className="flex flex-wrap gap-1 rounded-2xl border border-border bg-surface-card p-1">
              {(["month", "Q1", "Q2", "Q3", "Q4", "year"] as SummaryPeriod[]).map(p => (
                <button key={p} onClick={() => setSummaryPeriod(p)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${summaryPeriod === p ? "bg-brand-700 text-white" : "text-secondary hover:text-brand-700 dark:text-slate-400"}`}>
                  {p === "month" ? "Monthly" : p === "year" ? "Yearly" : p}
                </button>
              ))}
            </div>
          </>
        )}

        {/* Manager actions */}
        {selectedEmpId !== "all" && (
          <div className="ml-auto flex items-center gap-2">
            <Button onClick={() => setShowAssignModal(true)}>
              <Scale className="h-4 w-4" /> Extra Task · Deduction · Bonus
            </Button>
          </div>
        )}
      </div>

      {/* Sales targets — hidden for single-employee day view (shown inside DayPerfCard instead) */}
      {!(selectedEmpId !== "all" && viewMode === "day") && (
        <PerfSalesTargets
          selectedEmpId={selectedEmpId}
          onSelectEmp={setSelectedEmpId}
          period={viewMode === "month" ? summaryPeriod : "month"}
          year={viewYear}
          month={viewMonth}
        />
      )}

      {/* Competition leaderboards — when "All Employees" is selected */}
      {selectedEmpId === "all" && (
        <CompetitionSection year={viewYear} month={viewMonth} period={viewMode === "month" ? summaryPeriod : "month"} />
      )}

      {/* Content */}
      {selectedEmpId === "all" ? (
        viewMode === "day" ? (
          <AllDayView date={selectedDate} onEmpClick={(id) => setSelectedEmpId(id)} />
        ) : (
          <AllMonthView year={viewYear} month={viewMonth} tick={tick} period={summaryPeriod} onEmpClick={(id) => setSelectedEmpId(id)} />
        )
      ) : viewMode === "day" ? (
        <DayPerfCard
          emp={selectedEmp}
          date={selectedDate}
          onAddAdjustment={() => setShowAssignModal(true)}
        />
      ) : (
        <MonthView
          emp={selectedEmp}
          year={viewYear}
          month={viewMonth}
          period={summaryPeriod}
          onDayClick={(date) => { setSelectedDate(date); setViewMode("day"); }}
          onAddAdjustment={() => setShowAssignModal(true)}
        />
      )}

      {showAssignModal && selectedEmpId !== "all" && selectedEmp && (
        <AssignTaskModal
          emp={selectedEmp}
          defaultDate={viewMode === "day" ? selectedDate : today}
          onClose={() => setShowAssignModal(false)}
        />
      )}
    </div>
  );
}
