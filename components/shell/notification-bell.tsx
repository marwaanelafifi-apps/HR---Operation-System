"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { cn } from "@/lib/utils";
import { badgeText } from "@/lib/nav-badges";
import { useIdentity } from "@/components/identity-context";
import { getNotifications, type AppNotification } from "@/lib/notifications";
import { loadReadIds, onReadIdsChanged, saveReadIds } from "@/lib/notification-read-store";
import { onRequestsChanged } from "@/lib/requests-store";
import { onCRMChanged } from "@/lib/crm-store";
import { onHolidayNoticesChanged } from "@/lib/work-schedule";
import { onLeadsChanged } from "@/lib/leads-store";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const SHOWN = 8;

const TONE_DOT: Record<NonNullable<AppNotification["tone"]>, string> = {
  success: "bg-success-500",
  warning: "bg-warning-500",
  danger:  "bg-danger-500",
  default: "bg-brand-600",
};

/** Top-bar bell. Notifications come from getNotifications(); read state is shared with /notifications. */
export function NotificationBell() {
  const identity = useIdentity();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!identity.employeeId) { setNotifications([]); return; }
    const refresh = () => setNotifications(getNotifications(identity));
    const refreshRead = () => setReadIds(loadReadIds(identity.employeeId));
    refresh();
    refreshRead();
    const offs = [onRequestsChanged(refresh), onCRMChanged(refresh), onHolidayNoticesChanged(refresh), onLeadsChanged(refresh), onReadIdsChanged(refreshRead)];
    return () => offs.forEach(off => off());
  }, [identity]);

  const isUnread = (n: AppNotification) => n.unread && !readIds.has(n.id);
  const unreadCount = notifications.filter(isUnread).length;
  const shown = notifications.slice(0, SHOWN);

  function markAllRead() {
    const all = new Set([...readIds, ...notifications.map(n => n.id)]);
    setReadIds(all);
    saveReadIds(identity.employeeId, all);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={unreadCount > 0 ? `Notifications, ${badgeText(unreadCount)} unread` : "Notifications"}
        className="relative grid h-9 w-9 place-items-center rounded-lg text-secondary transition-colors duration-fast hover:bg-brand-50 hover:text-brand-700 data-[state=open]:bg-brand-50 data-[state=open]:text-brand-700 dark:hover:bg-white/[0.07] dark:hover:text-white dark:data-[state=open]:bg-white/[0.07]"
      >
        <Bell aria-hidden className="h-[18px] w-[18px]" />
        {unreadCount > 0 && (
          <span aria-hidden className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-700 px-1 text-[10px] font-semibold leading-none text-white tabular-nums ring-2 ring-surface-card dark:bg-brand-300 dark:text-brand-950">
            {badgeText(unreadCount)}
          </span>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold text-primary">
            Notifications{unreadCount > 0 && <span className="ml-1.5 font-normal text-muted">· {unreadCount} unread</span>}
          </p>
          {unreadCount > 0 && (
            <button type="button" onClick={markAllRead} className="rounded text-xs font-semibold text-link hover:text-link-hover hover:underline">
              Mark all read
            </button>
          )}
        </div>

        {shown.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-sm font-medium text-primary">You&apos;re all caught up</p>
            <p className="mt-1 text-xs text-muted">Decisions, assignments and reminders will show up here.</p>
          </div>
        ) : (
          <div className="max-h-[min(24rem,60vh)] overflow-y-auto p-1">
            {shown.map(n => {
              const unread = isUnread(n);
              const body = (
                <>
                  <span aria-hidden className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", unread ? TONE_DOT[n.tone ?? "default"] : "bg-transparent")} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-sm", unread ? "font-semibold text-primary" : "text-secondary")}>
                      {n.title}{unread && <span className="sr-only"> (unread)</span>}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{n.desc}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-muted tabular-nums">{n.time}</span>
                </>
              );
              return n.href ? (
                <DropdownMenuItem key={n.id} asChild className="items-start gap-3 rounded-md px-3 py-2.5">
                  <Link href={n.href}>{body}</Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem key={n.id} className="items-start gap-3 rounded-md px-3 py-2.5">{body}</DropdownMenuItem>
              );
            })}
          </div>
        )}

        <div className="border-t p-1">
          <DropdownMenuItem asChild className="justify-center py-2 text-sm font-semibold text-link">
            <Link href="/notifications">View all notifications</Link>
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
