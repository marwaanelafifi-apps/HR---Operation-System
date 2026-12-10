import { describe, expect, it } from "vitest";
import { hashPassword } from "./password";
import { SIGN_IN_FAILED_MESSAGE, isInactive, sessionGate, signInFailureDetail, verifySignIn, type SignInRecord } from "./sign-in";

async function person(id: string, email: string, password: string, extra: Partial<SignInRecord> = {}): Promise<SignInRecord> {
  const d = await hashPassword(password);
  return { id, email, status: "Active", passwordHash: d.hash, passwordSalt: d.salt, passwordIterations: d.iterations, ...extra };
}

describe("verifySignIn", () => {
  it("signs in an active employee with the right password (email case and spaces ignored)", async () => {
    const people = [await person("a", "Mona@Example.com", "Right-Pass-1")];
    const r = await verifySignIn(people, "  mona@example.COM ", "Right-Pass-1");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.employee.id).toBe("a");
  });

  it("refuses an inactive employee even with the right password", async () => {
    const people = [await person("b", "omar@example.com", "Right-Pass-1", { status: "Inactive" })];
    const r = await verifySignIn(people, "omar@example.com", "Right-Pass-1");
    expect(r).toMatchObject({ ok: false, reason: "inactive" });
  });

  it("reports a wrong password before looking at the status", async () => {
    const people = [await person("c", "sara@example.com", "Right-Pass-1", { status: "Inactive" })];
    const r = await verifySignIn(people, "sara@example.com", "wrong");
    expect(r).toMatchObject({ ok: false, reason: "wrong_password" });
  });

  it("treats an unknown email or a person without a login as no account", async () => {
    const people: SignInRecord[] = [{ id: "d", email: "nologin@example.com", status: "Active" }];
    expect(await verifySignIn(people, "nologin@example.com", "x")).toMatchObject({ ok: false, reason: "no_account" });
    expect(await verifySignIn(people, "nobody@example.com", "x")).toMatchObject({ ok: false, reason: "no_account" });
  });

  it("uses one neutral message on screen; only the audit detail names the reason", () => {
    expect(SIGN_IN_FAILED_MESSAGE).toBe("Incorrect email or password.");
    expect(SIGN_IN_FAILED_MESSAGE.toLowerCase()).not.toContain("inactive");
    expect(signInFailureDetail("inactive")).toBe("account inactive");
    expect(signInFailureDetail("wrong_password")).toBe("wrong password");
  });
});

describe("sessionGate", () => {
  const people: SignInRecord[] = [
    { id: "active", status: "Active" },
    { id: "gone", status: "Inactive" },
    { id: "fresh", status: "Active", mustChangePassword: true },
    { id: "legacy" },
  ];

  it("ends the session of an employee deactivated while signed in", () => {
    expect(sessionGate("gone", people)).toBe("inactive");
  });

  it("signs out a missing session or a deleted employee", () => {
    expect(sessionGate(null, people)).toBe("signed_out");
    expect(sessionGate("deleted", people)).toBe("signed_out");
  });

  it("keeps the forced password change and lets active people through", () => {
    expect(sessionGate("fresh", people)).toBe("must_change_password");
    expect(sessionGate("active", people)).toBe("ok");
    expect(sessionGate("legacy", people)).toBe("ok");
  });

  it("only the exact Inactive status counts as inactive", () => {
    expect(isInactive({ status: "Inactive" })).toBe(true);
    expect(isInactive({ status: "Active" })).toBe(false);
    expect(isInactive({})).toBe(false);
  });
});
