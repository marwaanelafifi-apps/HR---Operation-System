"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useIdentity } from "@/components/identity-context";
import { getNotifications, type AppNotification } from "@/lib/notifications";
import { loadReadIds, onReadIdsChanged, saveReadIds } from "@/lib/notification-read-store";
import { onRequestsChanged } from "@/lib/requests-store";
import { onCRMChanged } from "@/lib/crm-store";
import { onHolidayNoticesChanged } from "@/lib/work-schedule";

const TONE_DOT: Record<string, string> = {
  success: "bg-emerald-500",
  warning: "bg-amber-400",
  danger: "bg-rose-500",
  default: "bg-brand-600",
};

/** /notifications — the full inbox behind the top-bar bell. Read state is shared with the bell. */
export function NotificationsWorkspace() {
  const identity = useIdentity();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const refresh = () => setNotifications(getNotifications(identity));
    const refreshRead = () => setReadIds(loadReadIds(identity.employeeId));
    refresh();
    refreshRead();
    const offs = [onRequestsChanged(refresh), onCRMChanged(refresh), onHolidayNoticesChanged(refresh), onReadIdsChanged(refreshRead)];
    return () => offs.forEach(off => off());
  }, [identity]);

  const unread = notifications.filter(n => n.unread && !readIds.has(n.id));

  function markAllRead() {
    const all = new Set([...readIds, ...notifications.map(n => n.id)]);
    setReadIds(all);
    saveReadIds(identity.employeeId, all);
  }

  function markRead(id: string) {
    if (readIds.has(id)) return;
    const next = new Set([...readIds, id]);
    setReadIds(next);
    saveReadIds(identity.employeeId, next);
  }

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Decisions, assignments and reminders from across OpsHub, newest first."
        actions={<Button variant="outline" onClick={markAllRead} disabled={unread.length === 0}>{unread.length === 0 ? "All caught up" : "Mark all read"}</Button>}
      />
      <Card>
        <CardHeader>
          <CardTitle>Inbox</CardTitle>
          <Badge tone={unread.length > 0 ? "danger" : "success"}>{unread.length > 0 ? `${unread.length} unread` : "All read"}</Badge>
        </CardHeader>
        <CardContent>
          {notifications.length === 0 && (
            <EmptyState icon={<Bell className="h-5 w-5" />} title="No notifications right now" description="Decisions on your requests, new assignments and reminders appear here." />
          )}
          <ul>
            {notifications.map(n => {
              const isUnread = n.unread && !readIds.has(n.id);
              const dot = TONE_DOT[n.tone ?? "default"] ?? TONE_DOT.default;
              const title = <bdi>{n.title}</bdi>;
              return (
                <li key={n.id} className="flex gap-3 border-t border-border py-4 first:border-0">
                  <span aria-hidden className={`mt-1.5 h-2 w-2 flex-shrink-0 rounded-full ${isUnread ? dot : "bg-slate-300 dark:bg-slate-600"}`} />
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm text-primary ${isUnread ? "font-semibold" : "font-medium"}`}>
                      {isUnread && <span className="sr-only">Unread: </span>}
                      {n.href
                        ? <Link href={n.href} onClick={() => markRead(n.id)} className="rounded-sm underline-offset-4 hover:text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2">{title}</Link>
                        : title}
                    </p>
                    <p dir="auto" className="mt-0.5 text-start text-xs text-secondary">{n.desc}</p>
                  </div>
                  <span className="flex-shrink-0 text-xs text-muted">{n.time}</span>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
