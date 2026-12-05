import { describe, expect, it, vi } from "vitest";
import { secureToken, uid } from "./ids";

describe("secureToken", () => {
  it("keeps the prefix and the requested length", () => {
    const t = secureToken("welcome", 20);
    expect(t.startsWith("welcome-")).toBe(true);
    expect(t.length).toBe("welcome-".length + 20);
  });

  it("uses only the unambiguous alphabet", () => {
    const body = secureToken("", 500);
    expect(body).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]+$/);
  });

  it("does not repeat across many calls", () => {
    const seen = new Set(Array.from({ length: 2000 }, () => secureToken("exam")));
    expect(seen.size).toBe(2000);
  });

  it("draws from crypto.getRandomValues, never Math.random", () => {
    const spy = vi.spyOn(globalThis.crypto, "getRandomValues");
    const mathSpy = vi.spyOn(Math, "random");
    secureToken("app");
    expect(spy).toHaveBeenCalled();
    expect(mathSpy).not.toHaveBeenCalled();
    spy.mockRestore();
    mathSpy.mockRestore();
  });

  it("throws instead of falling back when crypto is unavailable", () => {
    const original = globalThis.crypto;
    vi.stubGlobal("crypto", undefined);
    expect(() => secureToken("welcome")).toThrow(/not available/);
    vi.stubGlobal("crypto", original);
  });
});

describe("uid", () => {
  it("prefixes and is unique", () => {
    const a = uid("deal");
    const b = uid("deal");
    expect(a.startsWith("deal-")).toBe(true);
    expect(a).not.toBe(b);
  });
});
