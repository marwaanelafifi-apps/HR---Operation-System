"use client";

import { Check } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { cn } from "@/lib/utils";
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
  const [active, setActive] = useState(-1);
  useEffect(() => { setActive(-1); }, [nameSearch, showDrop]);
  const optionId = (i: number) => `${listId}-opt-${i}`;

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape" && open) {
      // Close only the list; the dialog stays open with what was typed.
      e.preventDefault(); e.stopPropagation(); onShowDrop(false); return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { onShowDrop(true); return; }
      if (options.length === 0) return;
      setActive(i => e.key === "ArrowDown" ? (i + 1) % options.length : (i <= 0 ? options.length - 1 : i - 1));
      return;
    }
    if (e.key === "Home" && open && options.length) { e.preventDefault(); setActive(0); return; }
    if (e.key === "End" && open && options.length) { e.preventDefault(); setActive(options.length - 1); return; }
    if (e.key === "Enter" && open && active >= 0 && options[active]) { e.preventDefault(); onPick(options[active]); }
  }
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
        onKeyDown={onKeyDown}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        placeholder="Search employees without a login, or type a new name"
        className="text-base sm:text-sm"
      />
      {linked && (
        <p className="inline-flex items-center gap-1.5 text-xs text-success-700 dark:text-emerald-300"><Check className="h-3.5 w-3.5" aria-hidden />Linked to this employee&rsquo;s profile; role and email filled in.</p>
      )}
      {open && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border border-border bg-surface-raised shadow-lg">
          <ul id={listId} role="listbox" aria-label="Employees without a login" className="max-h-52 overflow-y-auto py-1">
            {options.map((e, i) => (
              <li key={e.id} id={optionId(i)} role="option" aria-selected={i === active}
                onMouseDown={ev => { ev.preventDefault(); onPick(e); }} onMouseEnter={() => setActive(i)}
                className={cn("flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left", i === active && "bg-brand-50 dark:bg-slate-800")}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-primary"><bdi>{e.name}</bdi></span>
                    <span className="block truncate text-xs text-muted">{e.role}{e.department ? ` · ${e.department}` : ""}</span>
                  </span>
                  {e.employeeCode && <span className="text-xs tabular-nums text-muted">{e.employeeCode}</span>}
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
