"use client";

import { useEffect, useState } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { NotificationBell } from "./notification-bell";
import { ChatLauncher } from "./chat-launcher";

const ICON_BUTTON = "grid h-9 w-9 shrink-0 place-items-center rounded-lg text-secondary transition-colors duration-fast hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-white/[0.07] dark:hover:text-white";

/** Sidebar toggle (menu on phones, collapse on md+), breadcrumbs, global search, chats and the bell. */
export function Topbar({ crumbs, collapsed, onToggleCollapsed, onOpenMenu, onOpenSearch, chatOpen, onToggleChat }: {
  crumbs: string[];
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onOpenMenu: () => void;
  onOpenSearch: () => void;
  chatOpen: boolean;
  onToggleChat: () => void;
}) {
  const [mac, setMac] = useState(false);
  useEffect(() => { setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)); }, []);
  const shortcut = mac ? "⌘K" : "Ctrl K";
  const page = crumbs.at(-1);
  const parents = crumbs.slice(0, -1);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-surface-card px-4 dark:bg-surface-page sm:gap-3 sm:px-6 lg:px-8">
      <button type="button" onClick={onOpenMenu} aria-label="Open menu" className={`${ICON_BUTTON} -ml-1.5 md:hidden`}>
        <Menu aria-hidden className="h-5 w-5" />
      </button>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-pressed={collapsed}
            className={`${ICON_BUTTON} -ml-2 hidden md:grid`}
          >
            {collapsed ? <PanelLeftOpen aria-hidden className="h-[18px] w-[18px]" /> : <PanelLeftClose aria-hidden className="h-[18px] w-[18px]" />}
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">{collapsed ? "Expand sidebar" : "Collapse sidebar"}</TooltipContent>
      </Tooltip>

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
        className="flex h-9 items-center gap-2 rounded-lg text-sm text-muted transition-colors duration-fast hover:text-primary sm:w-60 sm:border sm:bg-surface-page sm:px-3 sm:hover:border-brand-200 dark:sm:hover:border-slate-500 max-sm:w-9 max-sm:justify-center max-sm:hover:bg-brand-50 dark:max-sm:hover:bg-white/[0.07]"
      >
        <Search aria-hidden className="h-4 w-4 shrink-0" />
        <span aria-hidden className="hidden flex-1 text-left sm:block">Search</span>
        <span className="sr-only">Search pages, leads, people and applications</span>
        <kbd aria-hidden className="hidden rounded border bg-surface-card px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted sm:block">{shortcut}</kbd>
      </button>

      <ChatLauncher open={chatOpen} onToggle={onToggleChat} className={ICON_BUTTON} />
      <NotificationBell />
    </header>
  );
}
