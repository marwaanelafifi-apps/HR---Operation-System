import { describe, expect, it } from "vitest";
import { canUseIdentitySwitcher, resolveIdentityId } from "./identity-store";
import { isDemoMode } from "./demo-mode";

describe("isDemoMode", () => {
  it("is on only for the exact value 'true'", () => {
    expect(isDemoMode("true")).toBe(true);
    for (const v of [undefined, "", "false", "1", "TRUE", "yes"]) expect(isDemoMode(v)).toBe(false);
  });
});

describe("canUseIdentitySwitcher", () => {
  it("is hidden when demo mode is off, for every role", () => {
    expect(canUseIdentitySwitcher(false, "CEO / Owner")).toBe(false);
    expect(canUseIdentitySwitcher(false, "Sales Manager")).toBe(false);
  });

  it("in demo mode only CEO / Owner may use it", () => {
    expect(canUseIdentitySwitcher(true, "CEO / Owner")).toBe(true);
    for (const role of ["Sales Manager", "Operations Admin", "Finance", "Broker", "Marketeer", "", null, undefined]) {
      expect(canUseIdentitySwitcher(true, role)).toBe(false);
    }
  });
});

describe("resolveIdentityId", () => {
  const base = { sessionId: "karim", sessionRole: "CEO / Owner", switchedId: "ahmed" };

  it("uses the session when demo mode is off, ignoring any stored switch", () => {
    expect(resolveIdentityId({ ...base, demoMode: false })).toBe("karim");
  });

  it("lets a CEO session view as someone else in demo mode", () => {
    expect(resolveIdentityId({ ...base, demoMode: true })).toBe("ahmed");
  });

  it("ignores a stored switch for non-CEO sessions, even in demo mode", () => {
    expect(resolveIdentityId({ demoMode: true, sessionId: "layla", sessionRole: "Finance", switchedId: "karim" })).toBe("layla");
    expect(resolveIdentityId({ demoMode: true, sessionId: "ahmed", sessionRole: "Broker", switchedId: "karim" })).toBe("ahmed");
  });

  it("falls back to the session when nothing is stored", () => {
    expect(resolveIdentityId({ ...base, demoMode: true, switchedId: null })).toBe("karim");
  });

  it("returns null without a session (no identity, nothing accessible)", () => {
    expect(resolveIdentityId({ demoMode: true, sessionId: null, sessionRole: null, switchedId: "karim" })).toBeNull();
  });
});
