"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ATTENDANCE_CHANGED, loadPersonMonth, loadUnattributedMonth, type DayRecord } from "@/lib/attendance-store";
import {
  ATTENDANCE_CSV_HEADER, attendanceCsvRows, monthCalendar, monthStats, payrollTotals, summaryRow,
  hasAnyStamp, sortSummary, unattributedDays, unattributedDaySet, workingDaysSoFar,
} from "@/lib/attendance-view";
import { EMPTY_PAY, type PayContext } from "@/lib/excuse-payroll";
import { financeQuery, parseFinanceMonth } from "@/lib/finance-view";
import { activeAllocations, onPayrollChanged } from "@/lib/payroll-store";
import { excusesOf, onRequestsChanged } from "@/lib/requests-store";
import { deductionsForEmployeeInMonth, onCRMChanged, type CRMDeduction } from "@/lib/crm-store";
import { downloadCsv, toCsv } from "@/lib/csv";
import { loadEmployees, type Employee } from "@/lib/employees-store";
import { getHolidayName, loadWorkSchedule, offDaysInMonth, type WorkSchedule } from "@/lib/work-schedule";
import { DaySheet } from "@/components/attendance/day-sheet";
import { CalendarLegend, MonthCalendar } from "@/components/attendance/month-calendar";
import { MonthNav, monthTitle } from "@/components/attendance/month-nav";
import { MonthSummary } from "@/components/attendance/month-summary";
import { EmployeesSummary } from "./employees-summary";

const ym = (year: number, month: number) => `${year}-${String(month + 1).padStart(2, "0")}`;

/** Finance › Employees Attendance: one person's month, then everyone's. Only stamps that name a person count for them. */
export function AttendanceSection() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [employees, setEmployees] = useState<Employee[]>([]);
  // The chosen person and month live in the URL (?employee=&month=YYYY-MM), so a reload or a shared link keeps them.
  const [selectedId, setSelectedIdState] = useState(() => searchParams.get("employee") ?? "");
  const [chosen, setChosen] = useState(() => !!searchParams.get("employee"));
  const [view, setViewState] = useState(() => parseFinanceMonth(searchParams.get("month")));
  const [schedule, setSchedule] = useState<WorkSchedule | null>(null);
  const [personRecords, setPersonRecords] = useState<Record<string, Record<number, DayRecord>>>({});
  const [unnamed, setUnnamed] = useState<Record<number, DayRecord>>({});
  const [payMap, setPayMap] = useState<Record<string, PayContext>>({});
  const [adjMap, setAdjMap] = useState<Record<string, CRMDeduction[]>>({});
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [exported, setExported] = useState("");
  const personHeading = useRef<HTMLHeadingElement>(null);
  const { year, month } = view;
  const syncUrl = (id: string, v: { year: number; month: number }) =>
    router.replace(`${pathname}?${financeQuery(searchParams.toString(), id, v.year, v.month)}`, { scroll: false });
  const setSelectedId = (id: string) => { setSelectedIdState(id); syncUrl(id, view); };
  const setView = (v: { year: number; month: number }) => { setViewState(v); syncUrl(selectedId, v); };

  useEffect(() => {
    // Active people first, then the rest (their past months still matter for payroll).
    // Inactive people last (their past months still matter for payroll); "In field" is a working status.
    const list = loadEmployees().slice().sort((a, b) => Number(a.status === "Inactive") - Number(b.status === "Inactive") || a.name.localeCompare(b.name));
    setEmployees(list);
    setSelectedIdState(id => (id && list.some(e => e.id === id) ? id : list[0]?.id || ""));
    setSchedule(loadWorkSchedule());
  }, []);

  useEffect(() => {
    const load = () => {
      const people = loadEmployees();
      setPersonRecords(Object.fromEntries(people.map(e => [e.id, loadPersonMonth(e.id, year, month)])));
      setUnnamed(loadUnattributedMonth(year, month));
      setAdjMap(Object.fromEntries(people.map(e => [e.id, deductionsForEmployeeInMonth(e.id, year, month)])));
      setPayMap(Object.fromEntries(people.map(e => [e.id, { excuses: excusesOf({ employeeId: e.id, employeeName: e.name }), monthEnd: activeAllocations(e.id) }])));
    };
    load();
    window.addEventListener(ATTENDANCE_CHANGED, load);
    const offs = [onCRMChanged(load), onRequestsChanged(load), onPayrollChanged(load)];
    return () => { window.removeEventListener(ATTENDANCE_CHANGED, load); offs.forEach(f => f()); };
  }, [year, month]);

  const offDays = useMemo(() => (schedule ? offDaysInMonth(year, month, schedule) : new Set<number>()), [schedule, year, month]);
  const person = employees.find(e => e.id === selectedId);
  const records = useMemo(() => personRecords[selectedId] ?? {}, [personRecords, selectedId]);
  const adjustments = adjMap[selectedId] ?? [];
  const payCtx = payMap[selectedId] ?? EMPTY_PAY;
  const unattributed = unattributedDays(unnamed);
  // Days whose stamps name nobody: no one is credited and no one is charged an absence.
  const unknownDays = useMemo(() => unattributedDaySet(unnamed), [unnamed]);

  const rows = useMemo(() => (schedule
    ? employees.map(e => summaryRow(e, personRecords[e.id] ?? {}, adjMap[e.id] ?? [], year, month, offDays, schedule, undefined, unknownDays, payMap[e.id] ?? EMPTY_PAY))
    : []), [employees, personRecords, adjMap, payMap, year, month, offDays, schedule, unknownDays]);

  // Open on the person with the most days taken off pay, once; after that the selection stays put.
  useEffect(() => {
    if (!chosen && rows.length) { setSelectedIdState(sortSummary(rows, { key: "net", dir: "desc" })[0].id); setChosen(true); }
  }, [rows, chosen]);

  if (!schedule || !person) {
    return <div className="space-y-3"><Skeleton className="h-11 w-full sm:w-80" /><Skeleton className="h-28 w-full" /><Skeleton className="h-80 w-full" /></div>;
  }

  const stats = monthStats(records, year, month, offDays, schedule, undefined, unknownDays, payCtx);
  const pay = payrollTotals(adjustments, stats.delayDeductDays);
  const noRecords = !hasAnyStamp(records);
  const days = monthCalendar(year, month, records, offDays, ds => getHolidayName(ds, schedule), schedule, adjustments, undefined, noRecords || unknownDays, payCtx);
  const csvFor = (e: Employee) => {
    const own = personRecords[e.id] ?? {};
    return attendanceCsvRows(e.name, own, year, month, offDays, ds => getHolidayName(ds, schedule), schedule, adjMap[e.id] ?? [], undefined, hasAnyStamp(own) ? unknownDays : true, payMap[e.id] ?? EMPTY_PAY);
  };

  function exportCsv(scope: "one" | "all") {
    const list = scope === "one" ? [person!] : employees;
    const data = list.flatMap(csvFor);
    const name = scope === "one" ? person!.name.replace(/\s+/g, "-").toLowerCase() : "all";
    downloadCsv(`attendance-${name}-${ym(year, month)}.csv`, toCsv(ATTENDANCE_CSV_HEADER, data));
    setExported(`Downloaded ${data.length} rows for ${scope === "one" ? person!.name : `${list.length} people`}, ${monthTitle(year, month)}.`);
  }

  function selectPerson(id: string) {
    setSelectedId(id);
    setChosen(true);
    setOpenDay(null);
    personHeading.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    personHeading.current?.focus({ preventScroll: true });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <label htmlFor="finance-employee" className="mb-1 block text-sm font-medium text-primary">Employee</label>
            <Select value={selectedId} onValueChange={id => { setSelectedId(id); setChosen(true); setOpenDay(null); }}>
              <SelectTrigger id="finance-employee" className="h-11 w-full sm:w-72"><SelectValue /></SelectTrigger>
              <SelectContent>
                {employees.map(e => <SelectItem key={e.id} value={e.id}>{e.name} · {e.role}{e.status === "Inactive" ? " (inactive)" : ""}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <MonthNav year={year} month={month} onChange={v => { setView(v); setOpenDay(null); }} />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" className="h-11" onClick={() => exportCsv("one")}><Download className="h-4 w-4" />Export {person.name}</Button>
          <Button className="h-11" onClick={() => exportCsv("all")}><Download className="h-4 w-4" />Export everyone</Button>
        </div>
      </div>
      <p role="status" className="text-sm text-success-700 dark:text-emerald-300">{exported}</p>

      <div className="flex items-start gap-3 rounded-md border border-blue-200 bg-info-50 p-4 text-info-700 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200">
        <Info className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <p className="text-pretty text-sm">
          Prototype: check-ins are stored on each device, so this page counts only check-ins made in this browser, kept per person. Late arrivals and early leave (from 12 Dec 2026) are deducted by the HR table after approved excuses and month-end hours; waiting excuses and same-day choices are not deducted yet.
          {unattributed > 0 && ` ${unattributed} day${unattributed === 1 ? " has" : "s have"} older check-ins that name nobody; they are not counted for anyone.`}
          {" "}Manager deductions and bonuses are counted for everyone.
        </p>
      </div>

      <section aria-labelledby="finance-person" className="space-y-6">
        <h2 id="finance-person" ref={personHeading} tabIndex={-1} className="scroll-mt-24 text-lg font-semibold text-primary focus:outline-none">
          {person.name} · {monthTitle(year, month)}
        </h2>
        {noRecords && <p className="text-pretty text-sm text-secondary">No check-in on this device names {person.name} in {monthTitle(year, month)}, so absences are not counted. Deductions and bonuses below are complete.</p>}
        <MonthSummary stats={stats} pay={pay} workingDaysSoFar={workingDaysSoFar(year, month, offDays)} absenceKnown={!noRecords} />
        <Section title="Calendar" description="Select a day for its stamps, late arrival and any deduction or bonus.">
          <div className="space-y-4">
            <CalendarLegend />
            <MonthCalendar year={year} month={month} days={days} onOpen={setOpenDay} selected={openDay} />
          </div>
        </Section>
      </section>

      <Section title={`All employees · ${monthTitle(year, month)}`} description="Deductions include late arrivals, early leave and manager deductions, after excuses. Net is deductions minus bonuses, in days of pay.">
        <EmployeesSummary rows={rows} selectedId={selectedId} onSelect={selectPerson} />
      </Section>

      <DaySheet day={openDay !== null ? days[openDay - 1] ?? null : null} record={openDay !== null ? records[openDay] ?? {} : {}}
        adjustments={adjustments} schedule={schedule} person={person.name} onClose={() => setOpenDay(null)} />
    </div>
  );
}
