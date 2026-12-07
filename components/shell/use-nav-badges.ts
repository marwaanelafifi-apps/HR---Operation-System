"use client";

import { useEffect, useState } from "react";
import type { GlobalIdentity } from "@/lib/identity-store";
import { computeNavBadges, type NavBadge } from "@/lib/nav-badges";
import { loadRequests, onRequestsChanged } from "@/lib/requests-store";
import { loadHRRequests, onHRRequestsChanged } from "@/lib/hr-requests-store";
import { loadLeads, onLeadsChanged } from "@/lib/leads-store";
import { loadDeals, onDealsChanged } from "@/lib/deals-store";
import { getUnreadCount, onChatChanged } from "@/lib/chat-store";

/** Live sidebar badge counts for the current identity. */
export function useNavBadges(identity: GlobalIdentity, ready: boolean): Record<string, NavBadge> {
  const [badges, setBadges] = useState<Record<string, NavBadge>>({});

  useEffect(() => {
    if (!ready || !identity.employeeRole) { setBadges({}); return; }
    const refresh = () => {
      const { visits, excuses } = loadRequests();
      const { vacations, letters } = loadHRRequests();
      setBadges(computeNavBadges({
        role: identity.employeeRole,
        employeeId: identity.employeeId,
        visits, excuses, vacations, letters,
        leads: loadLeads(),
        deals: loadDeals(),
        chatUnread: getUnreadCount(identity.employeeId),
      }));
    };
    refresh();
    const offs = [onRequestsChanged(refresh), onHRRequestsChanged(refresh), onLeadsChanged(refresh), onDealsChanged(refresh), onChatChanged(refresh)];
    return () => offs.forEach(off => off());
  }, [identity.employeeId, identity.employeeRole, ready]);

  return badges;
}
