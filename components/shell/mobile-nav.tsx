"use client";

import Link from "next/link";
import { useRef } from "react";
import { Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { badgeText, type NavBadge } from "@/lib/nav-badges";
import type { NavItem } from "@/lib/nav-config";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Sidebar, type SidebarProps } from "./sidebar";
import { NAV_ICONS } from "./nav-icons";

/** Below 768 px the sidebar lives in a left sheet. */
export function MobileSidebarSheet({ open, onOpenChange, onNavigated, sidebar }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after a link in the sheet was followed: focus moves to the page, not back to the menu button. */
  onNavigated: () => void;
  sidebar: Omit<SidebarProps, "collapsed" | "onNavigate">;
}) {
  const navigated = useRef(false);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        onCloseAutoFocus={e => { if (navigated.current) { e.preventDefault(); navigated.current = false; onNavigated(); } }}
        className="w-[min(18rem,85vw)] border-0 p-0 text-brand-100 md:hidden [&>button]:text-brand-100 [&>button]:focus:ring-brand-300 [&>button]:focus:ring-offset-0"
      >
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <SheetDescription className="sr-only">Main navigation</SheetDescription>
        <Sidebar
          {...sidebar}
          collapsed={false}
          onNavigate={() => { navigated.current = true; onOpenChange(false); }}
        />
      </SheetContent>
    </Sheet>
  );
}

/** Broker bottom navigation on phones: the four most-used pages plus "More" (the full menu). */
export function MobileBottomNav({ items, activeHref, badges, onOpenMore }: {
  items: NavItem[];
  activeHref?: string;
  badges: Record<string, NavBadge>;
  onOpenMore: () => void;
}) {
  if (items.length === 0) return null;
  const cell = "relative flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-brand-600";
  return (
    <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-40 border-t bg-surface-card pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="flex h-16">
        {items.map(item => {
          const Icon = NAV_ICONS[item.icon];
          const active = activeHref === item.href;
          const badge = badges[item.href];
          return (
            <li key={item.href} className="flex flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => window.dispatchEvent(new CustomEvent(`workspace:reset:${item.href}`))}
                className={cn(cell, active ? "text-brand-700 dark:text-brand-300" : "text-muted")}
              >
                <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-colors duration-fast", active && "bg-brand-50 dark:bg-white/[0.07]")}>
                  <Icon aria-hidden className="h-5 w-5" />
                </span>
                <span className={cn(active && "font-semibold")}>{item.label}</span>
                {badge && (
                  <>
                    <span aria-hidden className={cn("absolute left-1/2 top-1.5 ml-2 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-semibold leading-none tabular-nums", badge.tone === "attention" ? "bg-amber-300 text-amber-950" : "bg-brand-700 text-white")}>
                      {badgeText(badge.count)}
                    </span>
                    <span className="sr-only">, {badge.count} {badge.label}</span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
        <li className="flex flex-1">
          <button type="button" onClick={onOpenMore} className={cn(cell, "text-muted")}>
            <span className="grid h-7 w-12 place-items-center rounded-full"><Menu aria-hidden className="h-5 w-5" /></span>
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}
