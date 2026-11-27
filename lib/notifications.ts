// Dynamic per-user notifications derived from live localStorage state.

import { loadRequests } from "./requests-store";
import { loadLeads, loadActions } from "./leads-store";
import { loadAdjustments, loadExtraTasks } from "./crm-store";
import type { GlobalIdentity } from "./identity-store";

export type AppNotification = {
  id: string;
  title: string;
  desc: string;
  time: string;
  unread: boolean;
  href?: string;
  tone?: "default" | "success" | "warning" | "danger";
};

function relTime(iso: string | undefined): string {
  if (!iso) return "recent";
  try {
    const d = new Date(iso);
    const diff = Date.now() - d.getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return "now";
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    const days = Math.floor(h / 24);
    if (days < 7) return `${days}d ago`;
    return d.toLocaleDateString("en", { month: "short", day: "numeric" });
  } catch { return "recent"; }
}

const MANAGEMENT_ROLES = new Set(["CEO / Owner", "Sales Manager"]);

export function getNotifications(identity: GlobalIdentity): AppNotification[] {
  const notifications: AppNotification[] = [];
  const now = Date.now();
  const WEEK = 7 * 24 * 60 * 60 * 1000;
  const isRecent = (iso?: string) => {
    if (!iso) return false;
    try { return now - new Date(iso).getTime() < WEEK; } catch { return false; }
  };

  const requests = loadRequests();

  // 1. Decisions on MY submitted visits/excuses (approved/rejected)
  requests.visits
    .filter(v => v.employeeName === identity.employeeName && v.status !== "pending" && v.decidedAt)
    .slice(0, 5)
    .forEach(v => {
      notifications.push({
        id: `visit-${v.id}`,
        title: v.status === "approved" ? "Meeting approved" : "Meeting rejected",
        desc: `${v.clientName} · ${v.projectName || v.zone}${v.decisionNote ? ` — ${v.decisionNote}` : ""}`,
        time: relTime(v.decidedAt),
        unread: true,
        href: "/meetings",
        tone: v.status === "approved" ? "success" : "danger",
      });
    });
  requests.excuses
    .filter(e => e.employeeName === identity.employeeName && e.status !== "pending" && e.decidedAt)
    .slice(0, 5)
    .forEach(e => {
      notifications.push({
        id: `excuse-${e.id}`,
        title: e.status === "approved" ? "Excuse approved" : "Excuse rejected",
        desc: `${e.slot} · ${e.reason}${e.decisionNote ? ` — ${e.decisionNote}` : ""}`,
        time: relTime(e.decidedAt),
        unread: true,
        href: "/requests/excuse",
        tone: e.status === "approved" ? "success" : "danger",
      });
    });

  // 2. Extra tasks assigned to me
  loadExtraTasks()
    .filter(t => t.targetEmployeeId === identity.employeeId && isRecent(t.createdAt))
    .forEach(t => {
      notifications.push({
        id: `extra-${t.id}`,
        title: "New task from manager",
        desc: t.note + (t.deductionDays > 0 ? ` · ${t.deductionDays}d deduction if missed` : ""),
        time: relTime(t.createdAt),
        unread: !t.acknowledged,
        href: "/crm/tasks",
        tone: t.deductionDays > 0 ? "warning" : "default",
      });
    });

  // 3. Bonuses/deductions applied to me
  loadAdjustments()
    .filter(a => a.employeeId === identity.employeeId && isRecent(a.createdAt))
    .slice(0, 3)
    .forEach(a => {
      notifications.push({
        id: `adj-${a.id}`,
        title: a.kind === "bonus" ? `Bonus · +${a.days}d` : `Deduction · −${a.days}d`,
        desc: a.note + (a.createdBy ? ` — by ${a.createdBy}` : ""),
        time: relTime(a.createdAt),
        unread: true,
        href: "/attendance",
        tone: a.kind === "bonus" ? "success" : "warning",
      });
    });

  // 4. Leads assigned to me (brokers)
  if (identity.department === "Sales") {
    loadLeads()
      .filter(l => l.assignedToId === identity.employeeId && isRecent(l.assignedAt))
      .slice(0, 5)
      .forEach(l => {
        notifications.push({
          id: `lead-${l.id}`,
          title: "New lead assigned",
          desc: `${l.clientName} · ${l.interestType}${l.budget ? ` · ${l.budget}` : ""}`,
          time: relTime(l.assignedAt),
          unread: true,
          href: "/leads",
          tone: "default",
        });
      });

    // Overdue follow-ups
    const overdue = loadLeads().filter(l =>
      l.assignedToId === identity.employeeId &&
      l.nextActionDate && new Date(l.nextActionDate).getTime() < now &&
      l.status !== "Won" && l.status !== "Disqualified"
    );
    if (overdue.length > 0) {
      notifications.push({
        id: "overdue-leads",
        title: `${overdue.length} overdue follow-up${overdue.length > 1 ? "s" : ""}`,
        desc: overdue.slice(0, 3).map(l => l.clientName).join(", ") + (overdue.length > 3 ? ` +${overdue.length - 3} more` : ""),
        time: "now",
        unread: true,
        href: "/leads",
        tone: "warning",
      });
    }
  }

  // 5. Management: pending approvals + fresh unassigned leads
  if (MANAGEMENT_ROLES.has(identity.employeeRole)) {
    const pendingVisits = requests.visits.filter(v => v.status === "pending");
    const pendingExcuses = requests.excuses.filter(e => e.status === "pending");
    if (pendingVisits.length > 0) {
      notifications.push({
        id: "pending-visits",
        title: `${pendingVisits.length} meeting request${pendingVisits.length > 1 ? "s" : ""} to review`,
        desc: pendingVisits.slice(0, 3).map(v => `${v.employeeName} → ${v.clientName}`).join(", ") + (pendingVisits.length > 3 ? ` +${pendingVisits.length - 3} more` : ""),
        time: "now",
        unread: true,
        href: "/approvals",
        tone: "warning",
      });
    }
    if (pendingExcuses.length > 0) {
      notifications.push({
        id: "pending-excuses",
        title: `${pendingExcuses.length} excuse request${pendingExcuses.length > 1 ? "s" : ""} to review`,
        desc: pendingExcuses.slice(0, 3).map(e => `${e.employeeName} · ${e.slot}`).join(", ") + (pendingExcuses.length > 3 ? ` +${pendingExcuses.length - 3} more` : ""),
        time: "now",
        unread: true,
        href: "/approvals",
        tone: "warning",
      });
    }
    const freshLeads = loadLeads().filter(l => l.status === "Fresh" && !l.assignedToId);
    if (freshLeads.length > 0) {
      notifications.push({
        id: "fresh-leads",
        title: `${freshLeads.length} unassigned fresh lead${freshLeads.length > 1 ? "s" : ""}`,
        desc: freshLeads.slice(0, 3).map(l => l.clientName).join(", ") + (freshLeads.length > 3 ? ` +${freshLeads.length - 3} more` : ""),
        time: "now",
        unread: true,
        href: "/leads",
        tone: "warning",
      });
    }
  }

  // 6. Lead actions on MY leads from other people (comments, rotations)
  if (identity.department === "Sales") {
    const myLeadIds = new Set(loadLeads().filter(l => l.submittedById === identity.employeeId).map(l => l.id));
    loadActions()
      .filter(a => a.createdById !== identity.employeeId && myLeadIds.has(a.leadId) && isRecent(a.createdAt))
      .slice(0, 5)
      .forEach(a => {
        notifications.push({
          id: `action-${a.id}`,
          title: `${a.createdByName}: ${a.actionType}`,
          desc: a.comment.slice(0, 80),
          time: relTime(a.createdAt),
          unread: true,
          href: "/leads",
          tone: "default",
        });
      });
  }

  return notifications.slice(0, 20);
}
