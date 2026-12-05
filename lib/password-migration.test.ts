import { describe, expect, it } from "vitest";
import { migratePlaintextPasswords } from "./password-migration";
import { hashPassword, verifyPassword } from "./password";

type Rec = {
  id: string; password?: string; passwordHash?: string; passwordSalt?: string;
  passwordIterations?: number; passwordSetAt?: string; mustChangePassword?: boolean;
};

describe("migratePlaintextPasswords", () => {
  it("hashes plaintext, deletes it, and forces a password change", async () => {
    const { records, migrated } = await migratePlaintextPasswords<Rec>([{ id: "a", password: "Legacy-Pass-1" }]);
    const r = records[0];
    expect(migrated).toBe(1);
    expect("password" in r).toBe(false);
    expect(JSON.stringify(r)).not.toContain("Legacy-Pass-1");
    expect(r.mustChangePassword).toBe(true);
    expect(r.passwordIterations).toBe(100_000);
    const ok = await verifyPassword("Legacy-Pass-1", { hash: r.passwordHash!, salt: r.passwordSalt!, iterations: r.passwordIterations! });
    expect(ok).toBe(true);
    const wrong = await verifyPassword("legacy-pass-1", { hash: r.passwordHash!, salt: r.passwordSalt!, iterations: r.passwordIterations! });
    expect(wrong).toBe(false);
  });

  it("drops stale plaintext but keeps an existing digest", async () => {
    const d = await hashPassword("Current-Pass-9");
    const input: Rec = { id: "b", password: "old-plain", passwordHash: d.hash, passwordSalt: d.salt, passwordIterations: d.iterations };
    const { records } = await migratePlaintextPasswords<Rec>([input]);
    expect("password" in records[0]).toBe(false);
    expect(records[0].passwordHash).toBe(d.hash);
    expect(records[0].mustChangePassword).toBeUndefined();
  });

  it("leaves records without plaintext untouched", async () => {
    const clean: Rec = { id: "c" };
    const { records, migrated } = await migratePlaintextPasswords<Rec>([clean]);
    expect(migrated).toBe(0);
    expect(records[0]).toBe(clean);
  });

  it("removes an empty plaintext field without inventing a credential", async () => {
    const { records } = await migratePlaintextPasswords<Rec>([{ id: "d", password: "" }]);
    expect("password" in records[0]).toBe(false);
    expect(records[0].passwordHash).toBeUndefined();
  });
});

describe("seed credentials", () => {
  it("ship digests only, never plaintext", async () => {
    const { employees } = await import("./mock-data");
    for (const e of employees as Array<Record<string, unknown>>) {
      expect(e.password).toBeUndefined();
      if (e.passwordHash) expect(e.mustChangePassword).toBe(true);
    }
    expect(employees.filter(e => "passwordHash" in e).length).toBe(6);
  });
});
