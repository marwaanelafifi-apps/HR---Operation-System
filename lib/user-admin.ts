// Pure rules for Settings › Users. Tested in user-admin.test.ts.
import { DEFAULT_ROLES } from "./permissions-store";

type Person = { id: string; name: string; role: string; status: string; email?: string; department?: string };

export const OWNER_ROLE = "CEO / Owner";

/** Active CEO / Owner accounts. */
function activeOwners(people: readonly Person[]): Person[] {
  return people.filter(p => p.role === OWNER_ROLE && p.status !== "Inactive");
}

export type UserChange = { kind: "delete" } | { kind: "update"; role: string; status: string };

/**
 * Why a change to `target` is not allowed, or null when it is.
 * - Nobody deletes or deactivates their own account (they would lock themselves out).
 * - The last active CEO / Owner cannot be deleted, deactivated or moved to another role.
 */
export function userChangeBlocked(target: Person, change: UserChange, actorId: string, people: readonly Person[]): string | null {
  const removes = change.kind === "delete" || change.status === "Inactive";
  if (target.id === actorId && removes) {
    return change.kind === "delete" ? "You can't delete your own account." : "You can't deactivate your own account.";
  }
  const isLastOwner = target.role === OWNER_ROLE && target.status !== "Inactive"
    && activeOwners(people).filter(p => p.id !== target.id).length === 0;
  if (isLastOwner && (removes || (change.kind === "update" && change.role !== OWNER_ROLE))) {
    return `${target.name} is the only active CEO / Owner. Give another person that role first.`;
  }
  return null;
}

export type UserFilter = { q: string; role: string; status: string };
export const ANY = "all";

export function filterUsers<T extends Person>(people: readonly T[], f: UserFilter): T[] {
  const q = f.q.trim().toLowerCase();
  return people.filter(p =>
    (f.role === ANY || p.role === f.role) &&
    (f.status === ANY || p.status === f.status) &&
    (!q || [p.name, p.role, p.department, p.status, p.email].join(" ").toLowerCase().includes(q)));
}

/** Roles offered in the user form: the live list, plus the person's current role if it was removed. */
export function roleOptions(liveRoles: readonly string[], current?: string): string[] {
  const list = [...liveRoles];
  if (current && !list.includes(current)) list.push(current);
  return list;
}

/** Roles added in Settings › Roles have no page access until the backend phase. */
export function isCustomRole(role: string): boolean {
  return !(DEFAULT_ROLES as readonly string[]).includes(role);
}
