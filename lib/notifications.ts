// Dynamic per-user notifications derived from live localStorage state.

import { isOwnRecord } from "./request-owner-migration";
import { loadRequests } from "./requests-store";
import { awaitingReview, reviewOutcomes } from "./document-review";
import { loadAllEmployeeDocs, loadEmployeeDocs } from "./employee-documents-store";
import { loadLeads, loadActions } from "./leads-store";
import { loadAdjustments, loadExtraTasks } from "./crm-store";
import { loadWorkSchedule, loadHolidayNotices } from "./work-schedule";
import { loadEmployees, hasLoginCredential, WELCOME_TOKEN_TTL_DAYS } from "./employees-store";
import { fmtDateGB, todayISO, relTime } from "./format";
import { hrTabHref } from "./hr-tabs";
import { loadApplications, loadLinks } from "./job-applications-store";
import { loadDeals } from "./deals-store";
import type { GlobalIdentity } from "./identity-store";
import { canAccessRoute } from "./access";
import { hasPermission } from "./permissions-store";
import { readAttendanceRecord } from "./attendance-store";
import { dayPay, minutesLabel } from "./excuse-payroll";
import { activeAllocations, loadMonthEndRuns } from "./payroll-store";

export type AppNotification = {
  id: string;
  title: string;
  desc: string;
  time: string;
  unread: boolean;
  href?: string;
  tone?: "default" | "success" | "warning" | "danger";
  _ts?: number; // internal sort key (ms since epoch), not displayed
};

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
  const ts = (iso?: string) => iso ? new Date(iso).getTime() : now;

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
        _ts: ts(v.decidedAt),
      });
    });
  requests.excuses
    .filter(e => isOwnRecord(e, identity) && e.status !== "pending" && e.decidedAt)
    .slice(0, 5)
    .forEach(e => {
      notifications.push({
        id: `excuse-${e.id}`,
        title: e.status === "approved" ? "Excuse approved" : "Excuse declined",
        desc: `${fmtDateGB(e.date)} · ${e.reason}${e.decisionNote ? ` — ${e.decisionNote}` : ""}${e.status === "rejected" ? ". The deduction for those minutes applies; the excuse time is back in your balance." : ""}`,
        time: relTime(e.decidedAt),
        unread: true,
        href: "/requests?tab=history",
        tone: e.status === "approved" ? "success" : "danger",
        _ts: ts(e.decidedAt),
      });
    });

  // 1b. Late or early minutes today that still need a choice (rules of 2026-12-12, section 3), and
  //     unused excuse time Finance applied at month end (section 5).
  {
    const ds = todayISO();
    const record = readAttendanceRecord(ds, identity.employeeId);
    const pay = dayPay(ds, record, loadWorkSchedule(), { excuses: requests.excuses.filter(e => isOwnRecord(e, identity)), monthEnd: activeAllocations(identity.employeeId, ds.slice(0, 7)) });
    for (const w of pay.windows.filter(x => x.state === "needs-decision")) {
      notifications.push({
        id: `decide-${ds}-${w.kind}`,
        title: w.kind === "late" ? "Late today: choose by the end of the day" : "Left early today: choose by the end of the day",
        desc: `${minutesLabel(w.uncovered)} not covered. Use excuse time or accept the deduction; after today the deduction applies.`,
        time: "today",
        unread: true,
        href: "/attendance?tab=month",
        tone: "warning",
        _ts: now,
      });
    }
    loadMonthEndRuns().filter(r => r.employeeId === identity.employeeId && !r.undoneAt && isRecent(r.appliedAt)).forEach(r => {
      notifications.push({
        id: `month-end-${r.id}`,
        title: "Unused excuse time applied",
        desc: `Finance used ${minutesLabel(r.minutes)} of your unused ${r.month} excuse time to cancel late or early deductions.`,
        time: relTime(r.appliedAt),
        unread: true,
        href: "/attendance?tab=month",
        tone: "success",
        _ts: ts(r.appliedAt),
      });
    });
  }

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
        _ts: ts(t.createdAt),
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
        _ts: ts(a.createdAt),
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
          _ts: ts(l.assignedAt),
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

  // 4b. Excuses to decide: whoever has hr_manage (Phase 6e), in HR › Approvals.
  if (hasPermission(identity.employeeRole, "hr_manage")) {
    const pendingExcuses = requests.excuses.filter(e => e.status === "pending");
    if (pendingExcuses.length > 0) {
      notifications.push({
        id: "pending-excuses",
        title: `${pendingExcuses.length} excuse request${pendingExcuses.length > 1 ? "s" : ""} to review`,
        desc: pendingExcuses.slice(0, 3).map(e => `${e.employeeName} · ${fmtDateGB(e.date)}`).join(", ") + (pendingExcuses.length > 3 ? ` +${pendingExcuses.length - 3} more` : ""),
        time: "now",
        unread: true,
        href: hrTabHref("approvals"),
        tone: "warning",
      });
    }
  }

  // 5. Management: pending approvals + fresh unassigned leads
  if (MANAGEMENT_ROLES.has(identity.employeeRole)) {
    const pendingVisits = requests.visits.filter(v => v.status === "pending");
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
          _ts: ts(a.createdAt),
        });
      });
  }

  // 6b. Deal notifications
  try {
    const deals = loadDeals();
    // Broker: manager approved or returned a deal I submitted
    if (identity.employeeRole === "Broker") {
      deals
        .filter(d => d.createdById === identity.employeeId)
        .forEach(d => {
          if (d.dealStatus !== "Pending approval" && d.dealStatus !== "Cancelled" && isRecent(d.createdAt)) {
            notifications.push({
              id: `deal-approved-${d.id}`,
              title: "Deal approved",
              desc: `${d.clientName} · ${d.projectName} — moved to ${d.dealStatus}`,
              time: relTime(d.createdAt),
              unread: true,
              href: "/deals",
              tone: "success",
              _ts: ts(d.createdAt),
            });
          }
          if (d.returnNote && d.returnedAt && isRecent(d.returnedAt)) {
            notifications.push({
              id: `deal-returned-${d.id}`,
              title: "Deal returned — needs update",
              desc: `${d.clientName} · ${d.projectName}: ${d.returnNote}`,
              time: relTime(d.returnedAt),
              unread: true,
              href: "/deals",
              tone: "warning",
              _ts: ts(d.returnedAt),
            });
          }
        });
    }
    // Management: pending deals awaiting approval
    if (MANAGEMENT_ROLES.has(identity.employeeRole)) {
      const pending = deals.filter(d => d.dealStatus === "Pending approval");
      if (pending.length > 0) {
        notifications.push({
          id: "pending-deals",
          title: `${pending.length} deal${pending.length > 1 ? "s" : ""} awaiting approval`,
          desc: pending.slice(0, 3).map(d => `${d.clientName} · ${d.projectName}`).join(", ") + (pending.length > 3 ? ` +${pending.length - 3} more` : ""),
          time: "now",
          unread: true,
          href: "/deals",
          tone: "warning",
        });
      }
    }
  } catch { /* storage unavailable */ }

  // 7. Holiday notices
  try {
    const sch = loadWorkSchedule();
    const hNotices = loadHolidayNotices();
    const todayStart = new Date(new Date().toDateString()).getTime();
    const sentDates = new Set(hNotices.map(n => n.holidayDate));
    const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    // 7a. Sent notices — all employees — bell stays until holiday passes
    hNotices.forEach(notice => {
      const hMs = new Date(notice.holidayDate + "T00:00:00").getTime();
      const diffDays = Math.round((hMs - todayStart) / 86400000);
      if (diffDays < 0) return;
      const holiday = sch.holidays.find(h => h.date === notice.holidayDate);
      const name = holiday?.name ?? notice.holidayName;
      const dow = new Date(notice.holidayDate + "T12:00:00").getDay();
      const when = diffDays === 0 ? "Today" : diffDays === 1 ? "Tomorrow" : `in ${diffDays} days`;
      notifications.push({
        id: `holiday-${notice.holidayDate}`,
        title: `Holiday: ${name}`,
        desc: `${DOW[dow]} ${notice.holidayDate} · ${when}`,
        time: relTime(notice.sentAt),
        unread: true,
        href: "/attendance",
        tone: diffDays <= 3 ? "warning" : "default",
        _ts: ts(notice.sentAt),
      });
    });

    // 7b. Full-access users: auto-alert when holiday ≤3 days away and not yet sent
    const FULL_ACCESS_SET = new Set(["CEO / Owner", "Sales Manager", "Operations Admin", "Finance"]);
    if (FULL_ACCESS_SET.has(identity.employeeRole)) {
      // Newly-onboarded employees who still need a login account. HR creates the profile;
      // only full-access users set the username/password. Driven by password presence (hasLoginCredential).
      try {
        const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;
        loadEmployees().forEach(emp => {
          if (hasLoginCredential(emp)) return;
          if (!emp.createdAt) return; // only emps created through the UI, not seeded mocks
          const createdMs = new Date(emp.createdAt).getTime();
          if (now - createdMs > SEVEN_DAYS) return;
          notifications.push({
            id: `setup-login-${emp.id}`,
            title: `Set up login for ${emp.name}`,
            desc: `${emp.role}${emp.department ? ` · ${emp.department}` : ""} — employee profile is ready, waiting for a username and password`,
            time: relTime(emp.createdAt),
            unread: true,
            href: `/admin?tab=users&linkEmployee=${encodeURIComponent(emp.id)}`,
            tone: "warning",
            _ts: createdMs,
          });
        });
      } catch { /* storage unavailable */ }

      // Welcome link not yet activated (Gap #2)
      try {
        loadEmployees().forEach(emp => {
          if (!emp.welcomeToken || !emp.welcomeTokenCreatedAt) return;
          if (hasLoginCredential(emp)) return; // already activated
          const sentMs = new Date(emp.welcomeTokenCreatedAt).getTime();
          const ageMs = now - sentMs;
          const ageDays = Math.floor(ageMs / 86400000);
          if (ageDays < 1) return;
          const expired = ageMs > WELCOME_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;
          notifications.push({
            id: `welcome-pending-${emp.id}`,
            title: expired ? `Welcome link expired: ${emp.name}` : `Welcome link not activated: ${emp.name}`,
            desc: expired
              ? `Sent ${ageDays} days ago — link expired. Regenerate and resend via Admin → Users.`
              : `Sent ${ageDays} day${ageDays > 1 ? "s" : ""} ago — ${emp.name.split(" ")[0]} hasn't set up their account yet`,
            time: `${ageDays}d ago`,
            unread: true,
            href: `/admin?tab=users&linkEmployee=${encodeURIComponent(emp.id)}`,
            tone: expired ? "danger" : "warning",
            _ts: sentMs,
          });
        });
      } catch { /* storage unavailable */ }

      // New employee starts today (Gap #4)
      try {
        const todayStr = todayISO();
        loadEmployees().forEach(emp => {
          if (emp.joined !== todayStr) return;
          notifications.push({
            id: `first-day-${emp.id}`,
            title: `First day: ${emp.name}`,
            desc: `${emp.role}${emp.department ? ` · ${emp.department}` : ""} — today is their first day`,
            time: "today",
            unread: true,
            href: "/hr",
            tone: "success",
            _ts: now - 1,
          });
        });
      } catch { /* storage unavailable */ }

      sch.holidays.forEach(h => {
        if (sentDates.has(h.date)) return;
        const hMs = new Date(h.date + "T00:00:00").getTime();
        const diffDays = Math.round((hMs - todayStart) / 86400000);
        if (diffDays < 0 || diffDays > 3) return;
        const dow = new Date(h.date + "T12:00:00").getDay();
        const when = diffDays === 0 ? "Today" : diffDays === 1 ? "Tomorrow" : `in ${diffDays} days`;
        notifications.push({
          id: `confirm-holiday-${h.date}`,
          title: `Send holiday announcement: ${h.name}`,
          desc: `${DOW[dow]} ${fmtDateGB(h.date)} · ${when} — confirm in HR › Holidays`,
          time: "now",
          unread: true,
          href: hrTabHref("holidays"),
          tone: "warning",
          _ts: now,
        });
      });
    }
  } catch { /* storage unavailable */ }

  // 8. New job applications — notify management / HR
  const RECRUITMENT_ROLES = new Set(["CEO / Owner", "Sales Manager", "Operations Admin", "Finance"]);
  if (RECRUITMENT_ROLES.has(identity.employeeRole)) {
    try {
      const apps = loadApplications();
      const newApps = apps.filter(a => a.status === "New" && isRecent(a.submittedAt));
      const reviewApps = apps.filter(a => a.status === "Under Review");
      const pendingDecision = apps.filter(a =>
        a.status === "Interview Done" || a.status === "Second Interview"
      );
      if (newApps.length > 0) {
        notifications.push({
          id: "new-applications",
          title: `${newApps.length} new application${newApps.length > 1 ? "s" : ""} received`,
          desc: newApps.slice(0, 3).map(a => `${a.fullName} · ${a.jobTitle}`).join(", ") + (newApps.length > 3 ? ` +${newApps.length - 3} more` : ""),
          time: relTime(newApps[0]?.submittedAt),
          unread: true,
          href: "/hr?tab=recruitment",
          tone: "default",
          _ts: ts(newApps[0]?.submittedAt),
        });
      }
      if (pendingDecision.length > 0) {
        notifications.push({
          id: "pending-decision-apps",
          title: `${pendingDecision.length} application${pendingDecision.length > 1 ? "s" : ""} awaiting decision`,
          desc: pendingDecision.slice(0, 3).map(a => `${a.fullName} · ${a.jobTitle}`).join(", "),
          time: "now",
          unread: true,
          href: "/hr?tab=recruitment",
          tone: "warning",
        });
      }
      void reviewApps; // tracked but not separately surfaced to avoid noise

      // Link expiry alerts — expired active links and links expiring within 2 days
      try {
        const allLinks = loadLinks().filter(l => l.active && l.expiresAt);
        const now2 = Date.now();
        const expiredLinks = allLinks.filter(l => new Date(l.expiresAt!).getTime() < now2);
        const soonLinks = allLinks.filter(l => {
          const ms = new Date(l.expiresAt!).getTime() - now2;
          return ms >= 0 && ms < 2 * 86400000;
        });
        if (expiredLinks.length > 0) {
          notifications.push({
            id: "links-expired",
            title: `${expiredLinks.length} application link${expiredLinks.length > 1 ? "s" : ""} expired`,
            desc: expiredLinks.map(l => l.jobTitle).join(", ") + " — no longer accepting submissions",
            time: "now",
            unread: true,
            href: "/hr?tab=recruitment&sub=links",
            tone: "danger",
          });
        }
        if (soonLinks.length > 0) {
          notifications.push({
            id: "links-expiring-soon",
            title: `${soonLinks.length} application link${soonLinks.length > 1 ? "s" : ""} expiring soon`,
            desc: soonLinks.map(l => l.jobTitle).join(", "),
            time: "now",
            unread: true,
            href: "/hr?tab=recruitment&sub=links",
            tone: "warning",
          });
        }
      } catch { /* storage unavailable */ }
    } catch { /* storage unavailable */ }
  }

  // 9. Requested HR documents — notify the employee themselves
  try {
    const myDocs = loadEmployeeDocs(identity.employeeId).filter(d => d.status === "requested");
    if (myDocs.length > 0) {
      const oldest = myDocs.reduce((a, b) =>
        (a.requestedAt ?? "") < (b.requestedAt ?? "") ? a : b
      );
      notifications.push({
        id: "docs-requested",
        title: `${myDocs.length} document${myDocs.length > 1 ? "s" : ""} requested from HR`,
        desc: myDocs.map(d => d.name).join(", "),
        time: relTime(oldest.requestedAt),
        unread: true,
        href: "/profile?tab=documents",
        tone: "warning",
        _ts: oldest.requestedAt ? new Date(oldest.requestedAt).getTime() : now,
      });
    }
  } catch { /* storage unavailable */ }

  // 9b. Document review (Phase 7 A4): the employee hears the decision on each upload;
  // whoever has hr_manage hears about uploads waiting for review.
  try {
    const { rejected, approved } = reviewOutcomes(loadEmployeeDocs(identity.employeeId));
    for (const d of rejected) {
      notifications.push({
        id: `doc-rejected-${d.id}-${d.reviewedAt ?? ""}`,
        title: `${d.name} was not accepted`,
        desc: d.rejectedReason ? `${d.reviewedBy ?? "HR"}: ${d.rejectedReason}. Upload a new file.` : "Upload a new file.",
        time: relTime(d.reviewedAt),
        unread: true,
        href: "/profile?tab=documents",
        tone: "danger",
        _ts: ts(d.reviewedAt),
      });
    }
    for (const d of approved) {
      notifications.push({
        id: `doc-approved-${d.id}-${d.reviewedAt ?? ""}`,
        title: `${d.name} approved`,
        desc: `${d.reviewedBy ?? "HR"} accepted your file.`,
        time: relTime(d.reviewedAt),
        unread: true,
        href: "/profile?tab=documents",
        tone: "success",
        _ts: ts(d.reviewedAt),
      });
    }
  } catch { /* storage unavailable */ }
  if (hasPermission(identity.employeeRole, "hr_manage")) {
    try {
      const waiting = awaitingReview(loadAllEmployeeDocs().filter(d => d.employeeId !== identity.employeeId));
      const people = [...waiting.entries()];
      const total = people.reduce((n, [, ds]) => n + ds.length, 0);
      if (total > 0) {
        const names = new Map(loadEmployees().map(e => [e.id, e.name]));
        const oldest = people[0][1][0];
        notifications.push({
          id: `docs-to-review-${total}-${oldest.submittedAt ?? ""}`,
          title: `${total} document${total > 1 ? "s" : ""} to review`,
          desc: people.slice(0, 3).map(([id, ds]) => `${names.get(id) ?? "An employee"} (${ds.length})`).join(", ") + (people.length > 3 ? ` +${people.length - 3} more` : ""),
          time: relTime(oldest.submittedAt),
          unread: true,
          href: people.length === 1 ? `/profile?employeeId=${encodeURIComponent(people[0][0])}&tab=documents` : "/hr?tab=employees",
          tone: "warning",
          _ts: ts(oldest.submittedAt),
        });
      }
    } catch { /* storage unavailable */ }
  }

  // 10. Probation end notifications — notify management / HR
  const PROBATION_ROLES = new Set(["CEO / Owner", "Sales Manager", "Operations Admin", "Finance"]);
  if (PROBATION_ROLES.has(identity.employeeRole)) {
    try {
      const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
      const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
      const todayStart = new Date(new Date().toDateString()).getTime();
      loadEmployees().forEach(emp => {
        if (!emp.probationEndDate) return;
        const endMs = new Date(emp.probationEndDate + "T00:00:00").getTime();
        const diff = endMs - todayStart;
        const diffDays = Math.round(diff / 86400000);
        if (diff >= 0 && diff <= SEVEN_DAYS_MS) {
          const when = diffDays === 0 ? "today" : diffDays === 1 ? "tomorrow" : `in ${diffDays} days`;
          notifications.push({
            id: `probation-ending-${emp.id}`,
            title: `Probation ending: ${emp.name}`,
            desc: `${emp.role}${emp.department ? ` · ${emp.department}` : ""} — ends ${when}`,
            time: diffDays <= 1 ? "now" : `in ${diffDays}d`,
            unread: true,
            href: "/hr",
            tone: diffDays <= 1 ? "danger" : "warning",
            _ts: endMs,
          });
        } else if (diff < 0 && Math.abs(diff) <= THREE_DAYS_MS) {
          const daysAgo = Math.abs(diffDays);
          notifications.push({
            id: `probation-ended-${emp.id}`,
            title: `Probation ended: ${emp.name}`,
            desc: `${emp.role}${emp.department ? ` · ${emp.department}` : ""} — ended ${daysAgo <= 0 ? "today" : daysAgo === 1 ? "yesterday" : `${daysAgo} days ago`} — confirm employment decision`,
            time: daysAgo <= 0 ? "today" : `${daysAgo}d ago`,
            unread: true,
            href: "/hr",
            tone: "danger",
            _ts: endMs,
          });
        }
      });
    } catch { /* storage unavailable */ }
  }

  // 11. Document deadline warning — accepted candidates with start date but missing required docs
  if (RECRUITMENT_ROLES.has(identity.employeeRole)) {
    try {
      const apps = loadApplications();
      apps.filter(a => a.status === "Accepted" && a.startDate && !a.linkedEmployeeId).forEach(a => {
        const startMs = new Date(a.startDate! + "T00:00:00").getTime();
        const daysUntilStart = Math.round((startMs - Date.now()) / 86400000);
        if (daysUntilStart > 14) return; // only warn within 2 weeks
        const docs = loadEmployeeDocs(a.id); // won't exist yet — that's the point
        const missingRequired = docs.filter(d => d.required && d.status !== "received").length;
        if (missingRequired > 0) {
          const when = daysUntilStart <= 0 ? "today" : daysUntilStart === 1 ? "tomorrow" : `in ${daysUntilStart} days`;
          notifications.push({
            id: `docs-deadline-${a.id}`,
            title: `Required docs missing: ${a.fullName}`,
            desc: `Start date ${when} — ${missingRequired} required document${missingRequired > 1 ? "s" : ""} not yet received`,
            time: daysUntilStart <= 1 ? "now" : `${daysUntilStart}d`,
            unread: true,
            href: "/hr?tab=recruitment",
            tone: daysUntilStart <= 3 ? "danger" : "warning",
          });
        }
      });
    } catch { /* storage unavailable */ }
  }

  // Most recent first; items without _ts (aggregates like pending-visits) stay near the top
  notifications.sort((a, b) => (b._ts ?? now) - (a._ts ?? now));
  // Never link to a page the role cannot open (e.g. Finance has no Leads access).
  const reachable = notifications.filter(n => !n.href || canAccessRoute(n.href.split(/[?#]/)[0], identity.employeeRole));
  return reachable.slice(0, 20);
}
