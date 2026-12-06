"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { badgeText, type NavBadge } from "@/lib/nav-badges";
import type { NavItem as NavItemData } from "@/lib/nav-config";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { NAV_ICONS } from "./nav-icons";

/**
 * One sidebar link. The active item is drawn as a tab cut out of the rail: it takes the page
 * background and runs to the rail's edge, so it reads as continuous with the content it opened.
 */
export function NavItem({
  item, active, collapsed, badge, onNavigate,
}: {
  item: NavItemData;
  active: boolean;
  collapsed: boolean;
  badge?: NavBadge;
  onNavigate?: () => void;
}) {
  const Icon = NAV_ICONS[item.icon];
  const srBadge = badge ? `, ${badge.count} ${badge.label}` : "";

  const link = (
    <Link
      href={item.href}
      data-nav-link
      aria-current={active ? "page" : undefined}
      onClick={() => {
        onNavigate?.();
        // Lets a workspace return to its list view when its own link is clicked again
        // (a soft navigation to the same page does not remount it).
        window.dispatchEvent(new CustomEvent(`workspace:reset:${item.href}`));
      }}
      className={cn(
        "group relative flex h-9 items-center gap-3 text-sm transition-colors duration-fast",
        "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-300",
        collapsed ? "justify-center rounded-lg px-0" : "rounded-lg px-3",
        active
          ? "-mr-3 rounded-r-none bg-surface-page font-semibold text-brand-900 dark:text-brand-100"
          : "font-medium text-brand-100 hover:bg-white/[0.07] hover:text-white",
      )}
    >
      <Icon aria-hidden className={cn("h-[18px] w-[18px] shrink-0", active ? "text-brand-700 dark:text-brand-300" : "text-brand-300 group-hover:text-white")} />
      <span className={cn("min-w-0 flex-1 truncate", collapsed && "sr-only")}>
        {item.label}
        {badge && <span className="sr-only">{srBadge}</span>}
      </span>
      {badge && (
        <span
          aria-hidden
          className={cn(
            "grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold leading-none tabular-nums",
            collapsed && "absolute right-1.5 top-0.5 h-4 min-w-4 px-1 text-[10px]",
            badge.tone === "attention"
              ? "bg-amber-300 text-amber-950"
              : active ? "bg-brand-700 text-white" : "bg-white/15 text-white",
          )}
        >
          {badgeText(badge.count)}
        </span>
      )}
    </Link>
  );

  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.label}{badge ? ` · ${badge.count}` : ""}</TooltipContent>
    </Tooltip>
  );
}
