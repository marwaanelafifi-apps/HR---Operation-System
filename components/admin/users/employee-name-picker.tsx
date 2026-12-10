"use client";

import { Check } from "lucide-react";
import { useId } from "react";
import { Input } from "@/components/ui/input";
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
  const listId = useId();
  const open = showDrop && (options.length > 0 || !!nameSearch.trim());
  return (
    <div className="relative space-y-1.5">
      <label htmlFor="user-name" className="text-sm font-medium text-primary">Employee<span className="ml-0.5 text-danger-500">*</span></label>
      <Input
        id="user-name"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        value={nameSearch}
        onChange={e => onType(e.target.value)}
        onFocus={() => onShowDrop(true)}
        onBlur={() => setTimeout(() => onShowDrop(false), 150)}
        onKeyDown={e => { if (e.key === "Escape") onShowDrop(false); }}
        placeholder="Search employees without a login, or type a new name"
        className="text-base sm:text-sm"
      />
      {linked && (
        <p className="inline-flex items-center gap-1.5 text-xs text-success-700 dark:text-emerald-300"><Check className="h-3.5 w-3.5" aria-hidden />Linked to this employee&rsquo;s profile; role and email filled in.</p>
      )}
      {open && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border border-border bg-surface-raised shadow-lg">
          <ul id={listId} role="listbox" aria-label="Employees without a login" className="max-h-52 overflow-y-auto py-1">
            {options.map(e => (
              <li key={e.id} role="option" aria-selected={false}>
                <button type="button" onMouseDown={() => onPick(e)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-brand-50 dark:hover:bg-slate-800">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-primary">{e.name}</span>
                    <span className="block truncate text-xs text-muted">{e.role}{e.department ? ` · ${e.department}` : ""}</span>
                  </span>
                  {e.employeeCode && <span className="text-xs tabular-nums text-muted">{e.employeeCode}</span>}
                </button>
              </li>
            ))}
          </ul>
          {!exactMatch && nameSearch.trim() && (
            <p className="border-t border-border px-3 py-2 text-xs text-secondary">
              <span className="font-semibold text-primary">&ldquo;{nameSearch.trim()}&rdquo;</span> will be added as a new employee.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
