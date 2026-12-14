"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, ChevronsUpDown, LogOut, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useIdentity, saveIdentity } from "@/components/identity-context";
import { canUseIdentitySwitcher, loadSessionRole } from "@/lib/identity-store";
import { isDemoMode } from "@/lib/demo-mode";
import { loadEmployees, type Employee } from "@/lib/employees-store";

/**
 * The user card in the sidebar footer. Opens a menu with the profile link, the identity
 * switcher and sign out. The switcher list appears only in demo mode (NEXT_PUBLIC_DEMO_MODE=true)
 * and only when the signed-in user (not the "view as" identity) is CEO / Owner.
 */
export function UserMenu({ collapsed, onSignOut }: { collapsed: boolean; onSignOut: () => void }) {
  const identity = useIdentity();
  const [canSwitch, setCanSwitch] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);

  useEffect(() => {
    const allowed = canUseIdentitySwitcher(isDemoMode(), loadSessionRole());
    setCanSwitch(allowed);
    setEmployees(allowed ? loadEmployees().filter(e => e.status !== "Inactive") : []);
  }, [identity.employeeId]);

  const trigger = (
    <DropdownMenuTrigger
      aria-label={collapsed ? `Account menu for ${identity.employeeName}` : undefined}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg text-left transition-colors duration-fast hover:bg-white/[0.07]",
        "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-300",
        collapsed ? "justify-center p-1.5" : "p-2",
      )}
    >
      <span aria-hidden={!collapsed || undefined} className="contents"><Avatar name={identity.employeeName || "?"} className="h-8 w-8 ring-1 ring-white/20" /></span>
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-semibold text-white"><bdi>{identity.employeeName}</bdi></span>
            <span className="block truncate text-xs text-brand-300">{identity.employeeRole}<span className="sr-only">, account menu</span></span>
          </span>
          <ChevronsUpDown aria-hidden className="h-4 w-4 shrink-0 text-brand-300" />
        </>
      )}
    </DropdownMenuTrigger>
  );

  return (
    <DropdownMenu>
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent side="right">{identity.employeeName} · {identity.employeeRole}</TooltipContent>
        </Tooltip>
      ) : trigger}

      <DropdownMenuContent side={collapsed ? "right" : "top"} align={collapsed ? "end" : "start"} className="w-64">
        <DropdownMenuLabel className="font-normal">
          <span className="block truncate text-sm font-semibold text-primary"><bdi>{identity.employeeName}</bdi></span>
          <span className="block truncate text-xs text-muted">{identity.employeeRole} · {identity.department}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profile" className="gap-2"><UserRound aria-hidden className="h-4 w-4" /> My profile</Link>
        </DropdownMenuItem>

        {canSwitch && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
              View as (demo simulation)
            </DropdownMenuLabel>
            <div className="max-h-64 overflow-y-auto">
              {employees.map(emp => (
                <DropdownMenuItem key={emp.id} onSelect={() => saveIdentity(emp.id)} className="gap-2.5">
                  <Avatar name={emp.name} className="h-6 w-6 text-[10px]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate"><bdi>{emp.name}</bdi></span>
                    <span className="block truncate text-xs text-muted">{emp.role}</span>
                  </span>
                  {emp.id === identity.employeeId && <Check aria-label="Current" className="h-4 w-4 text-brand-700 dark:text-brand-300" />}
                </DropdownMenuItem>
              ))}
            </div>
          </>
        )}

        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onSignOut} className="gap-2 text-danger-700 focus:bg-danger-50 focus:text-danger-700 dark:text-rose-300 dark:focus:bg-rose-950 dark:focus:text-rose-200">
          <LogOut aria-hidden className="h-4 w-4" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
