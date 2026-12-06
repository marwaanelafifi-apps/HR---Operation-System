"use client";

import Image from "next/image";
import Link from "next/link";
import { type KeyboardEvent, type ReactNode } from "react";
import { Info, LogOut, Moon, PanelLeftClose, PanelLeftOpen, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { PRODUCT_NAME } from "@/lib/brand";
import type { NavBadge } from "@/lib/nav-badges";
import type { NavGroup } from "@/lib/nav-config";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SidebarGroup } from "./sidebar-group";
import { UserMenu } from "./user-menu";

const PROTOTYPE_NOTE = "Prototype · data is stored in this browser only";

/** Arrow keys, Home and End move focus between sidebar links (Tab still works as usual). */
function onNavKeyDown(e: KeyboardEvent<HTMLElement>) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
  const links = Array.from(e.currentTarget.querySelectorAll<HTMLAnchorElement>("a[data-nav-link]"));
  const i = links.indexOf(document.activeElement as HTMLAnchorElement);
  if (i === -1) return;
  e.preventDefault();
  const next =
    e.key === "Home" ? 0 :
    e.key === "End" ? links.length - 1 :
    e.key === "ArrowDown" ? (i + 1) % links.length :
    (i - 1 + links.length) % links.length;
  links[next]?.focus();
}

function FooterButton({ collapsed, label, onClick, children }: { collapsed: boolean; label: string; onClick: () => void; children: ReactNode }) {
  const button = (
    <button
      type="button"
      onClick={onClick}
      aria-label={collapsed ? label : undefined}
      className={cn(
        "flex h-8 items-center gap-2 rounded-md text-xs font-medium text-brand-100 transition-colors duration-fast hover:bg-white/[0.07] hover:text-white",
        "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-300",
        collapsed ? "w-full justify-center" : "flex-1 justify-center px-2",
      )}
    >
      {children}
      {!collapsed && <span>{label}</span>}
    </button>
  );
  if (!collapsed) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

export type SidebarProps = {
  groups: NavGroup[];
  activeHref?: string;
  badges: Record<string, NavBadge>;
  ready: boolean;
  collapsed: boolean;
  /** Absent in the mobile sheet, where the sidebar is always full width. */
  onToggleCollapsed?: () => void;
  dark: boolean;
  onToggleDark: () => void;
  onSignOut: () => void;
  onNavigate?: () => void;
};

export function Sidebar({
  groups, activeHref, badges, ready, collapsed, onToggleCollapsed, dark, onToggleDark, onSignOut, onNavigate,
}: SidebarProps) {
  return (
    <div className="flex h-full flex-col bg-surface-sidebar text-brand-100">
      {/* Brand */}
      <div className={cn("flex h-16 shrink-0 items-center", collapsed ? "justify-center px-2" : "px-4")}>
        <Link
          href="/"
          onClick={onNavigate}
          aria-label={`${PRODUCT_NAME}, home`}
          className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-white">
            <Image src="/logo-mark.png" alt="" width={36} height={36} priority className="h-8 w-8 object-contain" />
          </span>
          {!collapsed && (
            <span className="min-w-0 text-[15px] font-semibold leading-tight tracking-[-0.01em] text-white">
              {PRODUCT_NAME}
            </span>
          )}
        </Link>
      </div>

      {/* Navigation */}
      <nav aria-label="Main" onKeyDown={onNavKeyDown} className={cn("flex-1 overflow-y-auto overflow-x-hidden pb-4 pt-2", collapsed ? "px-3" : "px-3")}>
        {!ready ? (
          <div aria-hidden className="space-y-2 px-1 pt-1">
            {Array.from({ length: 7 }, (_, i) => <div key={i} className="h-8 rounded-lg bg-white/[0.06]" />)}
          </div>
        ) : (
          groups.map(group => (
            <SidebarGroup
              key={group.id}
              group={group}
              activeHref={activeHref}
              collapsed={collapsed}
              badges={badges}
              onNavigate={onNavigate}
            />
          ))
        )}
      </nav>

      {/* Footer */}
      <div className="shrink-0 space-y-1 border-t border-white/10 p-3">
        {onToggleCollapsed && (
          <FooterButton collapsed={collapsed} label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={onToggleCollapsed}>
            {collapsed ? <PanelLeftOpen aria-hidden className="h-4 w-4" /> : <PanelLeftClose aria-hidden className="h-4 w-4" />}
          </FooterButton>
        )}

        {ready && <UserMenu collapsed={collapsed} onSignOut={onSignOut} />}

        <div className={cn("flex gap-1", collapsed && "flex-col")}>
          <FooterButton collapsed={collapsed} label={dark ? "Light mode" : "Dark mode"} onClick={onToggleDark}>
            {dark ? <Sun aria-hidden className="h-4 w-4" /> : <Moon aria-hidden className="h-4 w-4" />}
          </FooterButton>
          <FooterButton collapsed={collapsed} label="Sign out" onClick={onSignOut}>
            <LogOut aria-hidden className="h-4 w-4" />
          </FooterButton>
        </div>

        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" aria-label={PROTOTYPE_NOTE} className="flex h-8 w-full items-center justify-center rounded-md text-brand-300 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-300">
                <Info aria-hidden className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">{PROTOTYPE_NOTE}</TooltipContent>
          </Tooltip>
        ) : (
          <p className="px-2 pt-1 text-[11px] leading-4 text-brand-300">{PROTOTYPE_NOTE}</p>
        )}
      </div>
    </div>
  );
}
