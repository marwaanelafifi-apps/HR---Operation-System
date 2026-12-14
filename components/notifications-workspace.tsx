"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

  return (
    <>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">Notifications &amp; alerts</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">Your live notifications derived from real-time workspace activity.</p>
        </div>
        <Button variant="outline" onClick={markAllRead}>{unread.length === 0 ? "All caught up" : "Mark all read"}</Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Inbox</CardTitle>
          <Badge tone={unread.length > 0 ? "danger" : "success"}>{unread.length > 0 ? `${unread.length} unread` : "All read"}</Badge>
        </CardHeader>
        <CardContent>
          {notifications.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-400">No notifications right now.</p>
          )}
          {notifications.map(n => {
            const isUnread = n.unread && !readIds.has(n.id);
            const dot = TONE_DOT[n.tone ?? "default"] ?? TONE_DOT.default;
            return (
              <div key={n.id} className="flex gap-3 border-t border-slate-100 py-4 first:border-0 dark:border-slate-800">
                <span className={`mt-1.5 h-2 w-2 flex-shrink-0 rounded-full ${isUnread ? dot : "bg-slate-200 dark:bg-slate-700"}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white"><bdi>{n.title}</bdi></p>
                  <p className="text-xs text-slate-500 mt-0.5">{n.desc}</p>
                </div>
                <span className="text-xs text-slate-400 flex-shrink-0">{n.time}</span>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </>
  );
}
