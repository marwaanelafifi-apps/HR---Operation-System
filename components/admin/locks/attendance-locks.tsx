"use client";

import { useEffect, useState } from "react";
import { loadUnlocks, saveUnlocks } from "@/lib/office-location";
import { useIdentity } from "@/components/identity-context";
import { readAttendanceRecord } from "@/lib/attendance-store";
import { Lock, Shield, Unlock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { attendanceUnlocks as defaultUnlocks } from "@/lib/mock-data";

/* ── Attendance locks ── */
// Prototype: attendance is stored per browser, not per employee, so today's real record can only
// be attributed to the active identity. Other rows show no time rather than invented ones.
export function AttendanceTab() {
  const { employeeId: activeId } = useIdentity();
  const [unlocks, setUnlocks] = useState(defaultUnlocks);
  const [todayRecord, setTodayRecord] = useState<{ checkIn?: { at: string }; checkOut?: { at: string } }>({});

  useEffect(() => {
    const saved = loadUnlocks();
    setUnlocks(list => list.map(u => u.employeeId in saved ? { ...u, unlocked: saved[u.employeeId] } : u));
    // Today's record in this browser (belongs to the active identity)
    setTodayRecord(readAttendanceRecord());
  }, []);

  const toggle = (id: string) => {
    const now = new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", hour12: true, month: "short", day: "numeric" }).format(new Date());
    const next = unlocks.map(u =>
      u.employeeId === id
        ? { ...u, unlocked: !u.unlocked, updatedAt: now }
        : u
    );
    setUnlocks(next);
    saveUnlocks(Object.fromEntries(next.map(u => [u.employeeId, u.unlocked])));
  };

  function getCheckInOut(empId: string): { checkIn?: string; checkOut?: string } {
    if (empId === activeId) {
      const fmt = (iso: string) => new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
      return {
        checkIn:  todayRecord.checkIn?.at  ? fmt(todayRecord.checkIn.at)  : undefined,
        checkOut: todayRecord.checkOut?.at ? fmt(todayRecord.checkOut.at) : undefined,
      };
    }
    return {};
  }

  return (
    <div className="rounded-3xl border border-brand-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="border-b border-brand-100 px-6 py-5 dark:border-slate-800">
        <h2 className="text-base font-semibold text-slate-950 dark:text-white">Attendance location locks</h2>
        <p className="mt-0.5 text-sm text-slate-500">
          GPS enforcement is active by default. Toggle <strong>ON</strong> to allow an employee to check in from any location, bypassing the radius requirement.
        </p>
      </div>

      <div className="divide-y divide-brand-100 dark:divide-slate-800">
        {unlocks.map(u => {
          const { checkIn, checkOut } = getCheckInOut(u.employeeId);
          return (
            <div key={u.employeeId} className="flex items-center gap-4 px-6 py-4">
              <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${u.unlocked ? "bg-amber-50 dark:bg-amber-950/40" : "bg-brand-50 dark:bg-brand-800"}`}>
                {u.unlocked
                  ? <Unlock className="h-4 w-4 text-amber-600" />
                  : <Lock className="h-4 w-4 text-brand-700 dark:text-brand-300" />
                }
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{u.employeeName}</p>
                {u.unlocked && (
                  <div className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5">
                    {checkIn && (
                      <span className="text-xs text-slate-500">Check in · <span className="font-medium text-slate-700 dark:text-slate-300">{checkIn}</span></span>
                    )}
                    {checkOut && (
                      <span className="text-xs text-slate-500">Check out · <span className="font-medium text-slate-700 dark:text-slate-300">{checkOut}</span></span>
                    )}
                    {u.updatedAt && (
                      <span className="text-xs text-amber-500 dark:text-amber-400">Bypassed · {u.updatedAt}</span>
                    )}
                    {u.reason && (
                      <span className="text-xs text-amber-600 dark:text-amber-400">{u.reason}</span>
                    )}
                  </div>
                )}
              </div>
              {u.unlocked && <Badge tone="warning">Bypass ON</Badge>}
              <button
                onClick={() => toggle(u.employeeId)}
                aria-label={u.unlocked ? "Lock — enforce GPS radius" : "Unlock — allow any location"}
                className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors duration-200 ${u.unlocked ? "bg-brand-700" : "bg-slate-200 dark:bg-slate-700"}`}
              >
                <span className={`block h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${u.unlocked ? "translate-x-5" : ""}`} />
              </button>
            </div>
          );
        })}
      </div>

      <div className="border-t border-brand-100 bg-brand-25 px-6 py-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800">
        <Shield className="mb-1 h-4 w-4 text-brand-400" />
        Each change is logged with a timestamp. Employees with bypass ON can check in from any location — this is flagged in their attendance record.
      </div>
    </div>
  );
}
