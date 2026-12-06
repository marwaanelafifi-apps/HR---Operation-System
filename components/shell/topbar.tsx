"use client";

import { useEffect, useState } from "react";
import { Menu, Search } from "lucide-react";
import { NotificationBell } from "./notification-bell";

/** Page title / breadcrumbs, global search and the notifications bell. */
export function Topbar({ crumbs, onOpenMenu, onOpenSearch }: {
  crumbs: string[];
  onOpenMenu: () => void;
  onOpenSearch: () => void;
}) {
  const [mac, setMac] = useState(false);
  useEffect(() => { setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)); }, []);
  const shortcut = mac ? "⌘K" : "Ctrl K";
  const page = crumbs.at(-1);
  const parents = crumbs.slice(0, -1);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-surface-card px-4 sm:gap-3 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Open menu"
        className="-ml-1.5 grid h-9 w-9 place-items-center rounded-lg text-secondary hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-white/[0.07] dark:hover:text-white md:hidden"
      >
        <Menu aria-hidden className="h-5 w-5" />
      </button>

      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-1.5 text-sm">
          {parents.map(c => (
            <li key={c} className="hidden shrink-0 items-center gap-1.5 text-muted sm:flex">
              {c}<span aria-hidden className="text-slate-300 dark:text-slate-600">/</span>
            </li>
          ))}
          {page && (
            <li aria-current="page" className="truncate font-semibold text-primary">{page}</li>
          )}
        </ol>
      </nav>

      <button
        type="button"
        onClick={onOpenSearch}
        aria-keyshortcuts={mac ? "Meta+K" : "Control+K"}
        aria-label="Search pages, leads, people and applications"
        className="flex h-9 items-center gap-2 rounded-lg text-sm text-muted transition-colors duration-fast hover:text-primary sm:w-60 sm:border sm:bg-surface-page sm:px-3 sm:hover:border-brand-200 dark:sm:hover:border-slate-500 max-sm:w-9 max-sm:justify-center max-sm:hover:bg-brand-50 dark:max-sm:hover:bg-white/[0.07]"
      >
        <Search aria-hidden className="h-4 w-4 shrink-0" />
        <span className="hidden flex-1 text-left sm:block">Search…</span>
        <kbd className="hidden rounded border bg-surface-card px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted sm:block">{shortcut}</kbd>
      </button>

      <NotificationBell />
    </header>
  );
}
