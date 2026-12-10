// Sign-in and session rules. Pure, so they can be tested without a browser.
//
// An Inactive employee can neither sign in nor keep a session. The sign-in screen shows the same
// neutral message for every failure, so it never reveals whether an account exists or is inactive;
// only the (admin-only) auth audit records the reason.

import { verifyPassword, type PasswordDigest } from "./password";

/** The fields these rules read. `Employee` from lib/employees-store satisfies it. */
export type SignInRecord = {
  id: string;
  email?: string;
  status?: string;
  passwordHash?: string;
  passwordSalt?: string;
  passwordIterations?: number;
  mustChangePassword?: boolean;
};

export type SignInFailure = "no_account" | "wrong_password" | "inactive";

export type SignInResult<T extends SignInRecord> =
  | { ok: true; employee: T }
  | { ok: false; reason: SignInFailure; employee?: T };

/** Shown for every failed sign-in, whatever the reason. */
export const SIGN_IN_FAILED_MESSAGE = "Incorrect email or password.";

export function isInactive(emp: Pick<SignInRecord, "status">): boolean {
  return emp.status === "Inactive";
}

/**
 * Checks an email/password pair against the stored PBKDF2 digests.
 * The password is verified before the status is looked at, so an inactive account takes the same
 * path (and about the same time) as an active one.
 */
export async function verifySignIn<T extends SignInRecord>(
  employees: T[],
  email: string,
  password: string,
): Promise<SignInResult<T>> {
  const wanted = email.trim().toLowerCase();
  const emp = employees.find(e => !!(e.passwordHash && e.passwordSalt) && e.email?.toLowerCase() === wanted);
  if (!emp?.passwordHash || !emp.passwordSalt) return { ok: false, reason: "no_account" };
  const digest: PasswordDigest = {
    hash: emp.passwordHash,
    salt: emp.passwordSalt,
    iterations: emp.passwordIterations ?? 100_000,
  };
  const passwordOk = await verifyPassword(password, digest);
  if (!passwordOk) return { ok: false, reason: "wrong_password", employee: emp };
  if (isInactive(emp)) return { ok: false, reason: "inactive", employee: emp };
  return { ok: true, employee: emp };
}

/** Audit-log wording for a failed sign-in (never shown on the sign-in screen). */
export function signInFailureDetail(reason: SignInFailure): string {
  switch (reason) {
    case "no_account": return "unknown email or no login";
    case "wrong_password": return "wrong password";
    case "inactive": return "account inactive";
  }
}

export type SessionGate = "signed_out" | "inactive" | "must_change_password" | "ok";

/**
 * What to do with the current session. A session whose employee was deleted counts as signed out;
 * one whose employee was deactivated is ended.
 */
export function sessionGate(sessionId: string | null, employees: SignInRecord[]): SessionGate {
  if (!sessionId) return "signed_out";
  const emp = employees.find(e => e.id === sessionId);
  if (!emp) return "signed_out";
  if (isInactive(emp)) return "inactive";
  if (emp.mustChangePassword) return "must_change_password";
  return "ok";
}
