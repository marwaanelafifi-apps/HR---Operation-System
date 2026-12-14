import { describe, expect, it } from "vitest";
import { autoDirType, startsRtl } from "./text-direction";

describe("typed Arabic text direction (Phase 8 A6)", () => {
  it("free-text inputs follow the typed script; emails, phones and numbers stay LTR", () => {
    expect(autoDirType(undefined)).toBe(true);
    expect(autoDirType("text")).toBe(true);
    expect(autoDirType("search")).toBe(true);
    for (const t of ["email", "tel", "number", "password", "url", "date", "time"]) expect(autoDirType(t)).toBe(false);
  });

  it("direction comes from the first strong character, as dir=auto does", () => {
    expect(startsRtl("منى عادل")).toBe(true);
    expect(startsRtl("123 شارع التحرير")).toBe(true);
    expect(startsRtl("Mona عادل")).toBe(false);
    expect(startsRtl("You: مرحبا")).toBe(false);
    expect(startsRtl("12345")).toBe(false);
  });
});
