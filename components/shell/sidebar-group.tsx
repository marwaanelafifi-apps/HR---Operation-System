"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import type { NavBadge } from "@/lib/nav-badges";
import type { NavGroup } from "@/lib/nav-config";
import { NavItem } from "./nav-item";

export function SidebarGroup({
  group, activeHref, collapsed, badges, onNavigate,
}: {
  group: NavGroup;
  activeHref?: string;
  collapsed: boolean;
  badges: Record<string, NavBadge>;
  onNavigate?: () => void;
}) {
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={group.label ? labelId : undefined} className={cn(group.label && "mt-5")}>
      {group.label && (
        collapsed ? (
          <>
            <span id={labelId} className="sr-only">{group.label}</span>
            <div aria-hidden className="mx-2 mb-2 h-px bg-white/10" />
          </>
        ) : (
          <p id={labelId} className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-300">
            {group.label}
          </p>
        )
      )}
      <ul className="space-y-0.5">
        {group.items.map(item => (
          <li key={item.href}>
            <NavItem
              item={item}
              active={activeHref === item.href}
              collapsed={collapsed}
              badge={badges[item.href]}
              onNavigate={onNavigate}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
