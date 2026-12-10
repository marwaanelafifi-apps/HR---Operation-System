"use client";

import type { Employee } from "@/lib/employees-store";

/** Add-user name field: pick an employee without a login, or type a new name. */
export function EmployeeNamePicker({ nameSearch, linked, showDrop, options, exactMatch, onType, onShowDrop, onPick }: {
  nameSearch: string;
  linked: boolean;
  showDrop: boolean;
  options: Employee[];
  exactMatch: boolean;
  onType: (value: string) => void;
  onShowDrop: (show: boolean) => void;
  onPick: (e: Employee) => void;
}) {
  return (
    <div className="relative">
      <label className="mb-1 block text-xs font-semibold text-slate-500">Employee Name *</label>
      <input value={nameSearch}
        onChange={e => onType(e.target.value)}
        onFocus={() => onShowDrop(true)}
        onBlur={() => setTimeout(() => onShowDrop(false), 150)}
        placeholder="Search profiles or type a new name…"
        className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
      {linked && (
        <p className="mt-1 text-xs text-brand-700 dark:text-brand-300">✓ Linked to existing employee profile · role and email pre-filled</p>
      )}
      {showDrop && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-brand-100 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-800">
          <div className="max-h-52 overflow-y-auto">
            {options.length === 0 && !nameSearch.trim() && (
              <p className="px-4 py-3 text-xs text-slate-400">No profiles without a user account found.</p>
            )}
            {options.map(e => (
              <button key={e.id} type="button"
                onMouseDown={() => onPick(e)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-700">
                <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-700 text-xs font-bold text-white">
                  {e.name.split(" ").slice(0, 2).map(w => w[0]).join("")}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{e.name}</p>
                  <p className="text-xs text-slate-400 truncate">{e.role} · {e.department}</p>
                </div>
                {e.employeeCode && <span className="text-[10px] font-mono text-slate-400">{e.employeeCode}</span>}
              </button>
            ))}
          </div>
          {!exactMatch && nameSearch.trim() && (
            <div className="border-t border-brand-100 dark:border-slate-700 px-4 py-2.5 text-xs text-slate-400">
              <span className="font-semibold text-slate-600 dark:text-slate-200">&ldquo;{nameSearch}&rdquo;</span> will be created as a new employee
            </div>
          )}
        </div>
      )}
    </div>
  );
}
