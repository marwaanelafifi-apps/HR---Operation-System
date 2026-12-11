"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { BriefcaseBusiness, ClipboardCheck, Contact, CornerDownLeft, Search, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { useIdentity } from "@/components/identity-context";
import { buildCommandItems, searchCommands, type CommandItem } from "@/lib/command-palette";
import { loadLeads } from "@/lib/leads-store";
import { loadEmployees } from "@/lib/employees-store";
import { loadApplications } from "@/lib/job-applications-store";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { NAV_ICONS } from "./nav-icons";

const RECORD_ICONS = { lead: Contact, employee: UserRound, application: ClipboardCheck } as const;

function iconFor(item: CommandItem) {
  if (item.icon === "lead" || item.icon === "employee" || item.icon === "application") return RECORD_ICONS[item.icon];
  return NAV_ICONS[item.icon] ?? BriefcaseBusiness;
}

/**
 * Ctrl/Cmd+K palette: jump to pages, leads, employees and applications.
 * Results are filtered by the viewer's access (lib/command-palette.ts).
 * Records are read from this browser's storage when the palette opens.
 */
export function CommandPalette({ open, onOpenChange, onNavigated }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigated: () => void;
}) {
  const identity = useIdentity();
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<CommandItem[]>([]);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const navigatedRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    navigatedRef.current = false;
    setItems(buildCommandItems({
      role: identity.employeeRole,
      employeeId: identity.employeeId,
      employeeName: identity.employeeName,
      department: identity.department,
      leads: loadLeads(),
      employees: loadEmployees(),
      applications: loadApplications(),
    }));
  }, [open, identity.employeeRole, identity.employeeId, identity.employeeName, identity.department]);

  const results = useMemo(() => searchCommands(items, query), [items, query]);

  useEffect(() => { setActive(0); }, [query]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function go(item: CommandItem) {
    navigatedRef.current = true;
    onOpenChange(false);
    const [path, search] = item.href.split("?");
    // Workspaces read their deep-link params when they mount; a same-page jump must reload them.
    if (path === pathname && search) window.location.assign(item.href);
    else router.push(item.href);
    onNavigated();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive(i => Math.min(i + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(results.length - 1); }
    else if (e.key === "Enter") { e.preventDefault(); const r = results[active]; if (r) go(r); }
  }

  const optionId = (i: number) => `cmd-option-${i}`;
  let lastGroup = "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="top-[12vh] max-w-xl -translate-y-0 gap-0 overflow-hidden p-0 data-[state=closed]:slide-out-to-top-[10%] data-[state=open]:slide-in-from-top-[10%] sm:w-[calc(100vw-2rem)]"
        onCloseAutoFocus={e => { if (navigatedRef.current) e.preventDefault(); }}
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">
          Jump to a page or a record you have access to. Use the arrow keys to move and Enter to open.
        </DialogDescription>

        <div className="flex items-center gap-3 border-b px-4 pr-12">
          <Search aria-hidden className="h-4 w-4 shrink-0 text-muted" />
          <input
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            role="combobox"
            aria-expanded="true"
            aria-controls="cmd-listbox"
            aria-autocomplete="list"
            aria-activedescendant={results.length ? optionId(active) : undefined}
            aria-label="Search pages, leads, people and applications"
            placeholder="Search pages, leads, people…"
            className="h-14 w-full bg-transparent text-base text-primary placeholder:text-muted focus:outline-none sm:text-sm"
          />
        </div>

        <ul id="cmd-listbox" role="listbox" ref={listRef} aria-label="Results" className="max-h-[min(26rem,60vh)] overflow-y-auto p-2">
          {results.length === 0 && (
            <li role="presentation" className="px-3 py-10 text-center text-sm text-muted">
              Nothing matches “{query}”. Try a name, a page or the last digits of a phone number.
            </li>
          )}
          {results.map((item, i) => {
            const Icon = iconFor(item);
            const heading = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            return (
              <li key={item.id} role="presentation">
                {heading && (
                  <p role="presentation" className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted first:pt-1">
                    {heading}
                  </p>
                )}
                <div
                  id={optionId(i)}
                  data-index={i}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => setActive(i)}
                  onClick={() => go(item)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm",
                    i === active ? "bg-brand-50 text-brand-900 dark:bg-white/[0.07] dark:text-white" : "text-primary",
                  )}
                >
                  <Icon aria-hidden className={cn("h-4 w-4 shrink-0", i === active ? "text-brand-700 dark:text-brand-300" : "text-muted")} />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium">{item.label}</span>
                    {item.hint && <span className="ml-2 text-xs text-muted">{item.hint}</span>}
                  </span>
                  {i === active && <CornerDownLeft aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted" />}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="hidden items-center gap-4 border-t px-4 py-2.5 text-[11px] text-muted sm:flex">
          <span><kbd className="font-sans font-semibold">↑ ↓</kbd> move</span>
          <span><kbd className="font-sans font-semibold">Enter</kbd> open</span>
          <span><kbd className="font-sans font-semibold">Esc</kbd> close</span>
          <span className="ml-auto">Only what your role can open is listed</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
