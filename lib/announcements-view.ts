// Announcements list and compose rules (pure, tested in announcements-view.test.ts).
// Reads the live employee and department lists passed in; the store is unchanged.

import type { Announcement, AudienceKind } from "./announcements-store";
import type { Department } from "./departments-store";
import { isPeopleDataRole } from "./profile-access";

type Person = { id: string; name: string };

export function isForMe(a: Announcement, depts: Department[], meId: string): boolean {
  if (a.audience === "all") return true;
  if (a.audience === "department") return !!depts.find(d => d.id === a.departmentId)?.memberIds.includes(meId);
  return a.targetIds.includes(meId);
}

/** "Everyone", "Sales team", "Mona Adel & Omar Nasser", "Mona Adel, Omar Nasser +2". */
export function audienceLabel(a: Announcement, depts: Department[], people: Person[]): string {
  if (a.audience === "all") return "Everyone";
  if (a.audience === "department") return depts.find(d => d.id === a.departmentId)?.name ?? "A department";
  const names = a.targetIds.map(id => people.find(e => e.id === id)?.name ?? "Former employee");
  if (names.length === 0) return "Nobody";
  if (names.length <= 2) return names.join(" & ");
  return `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
}

// ── Who may do what (Phase 6d, decision A6) ──────────────────────────────────

/** Posting and pinning: CEO / Owner, Operations Admin and HR roles. */
export const canPostAnnouncements = (role: string) => isPeopleDataRole(role);
export const canPinAnnouncements = (role: string) => isPeopleDataRole(role);

/** Deleting: the same roles delete any post; an author deletes their own (older posts: by name). */
export function canDeleteAnnouncement(a: Pick<Announcement, "postedBy" | "postedById">, me: { employeeId: string; employeeName: string; employeeRole: string }): boolean {
  if (isPeopleDataRole(me.employeeRole)) return true;
  if (a.postedById) return a.postedById === me.employeeId;
  return !!me.employeeName && a.postedBy.trim().toLowerCase() === me.employeeName.trim().toLowerCase();
}

/** Pinned first, then newest. */
export function sortAnnouncements(list: Announcement[]): Announcement[] {
  return [...list].sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : b.postedAt.localeCompare(a.postedAt)));
}

export type ComposeForm = { title: string; body: string; audience: AudienceKind; departmentId: string; targetIds: string[] };

/** What still blocks posting, named for the person (never a silently disabled button). */
export function composeErrors(f: ComposeForm): Partial<Record<"title" | "body" | "audience", string>> {
  const e: Partial<Record<"title" | "body" | "audience", string>> = {};
  if (!f.title.trim()) e.title = "Give the announcement a title.";
  if (!f.body.trim()) e.body = "Write the message.";
  if (f.audience === "department" && !f.departmentId) e.audience = "Choose the department to send it to.";
  if (f.audience === "specific" && f.targetIds.length === 0) e.audience = "Pick at least one person.";
  return e;
}
