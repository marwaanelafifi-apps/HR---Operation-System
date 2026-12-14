import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { companySettingsChange, hasSupportContact, resolveSupportContact, validateCompanySettings } from "./company-settings";
import { readSettingsFile, settingsKeyConfigured, settingsKeyMatches, writeSettingsFile } from "./server/settings-file";

describe("company settings rules (Phase 8 A1)", () => {
  it("both fields are optional; phones go through toWhatsAppNumber, emails are checked", () => {
    expect(validateCompanySettings({})).toEqual({ ok: true, value: { supportPhone: "", supportEmail: "" } });
    expect(validateCompanySettings({ supportPhone: " 0100 123 4567 ", supportEmail: " HR@Example.com " }))
      .toEqual({ ok: true, value: { supportPhone: "0100 123 4567", supportEmail: "hr@example.com" } });
    expect(validateCompanySettings({ supportPhone: "+20 100 123 4567" }).ok).toBe(true);
    const bad = validateCompanySettings({ supportPhone: "12ab", supportEmail: "hr@" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors.supportPhone).toMatch(/country code/);
      expect(bad.errors.supportEmail).toMatch(/hr@example.com/);
    }
    expect(validateCompanySettings({ supportPhone: "12345" }).ok).toBe(false); // too short for WhatsApp
    expect(validateCompanySettings({ supportPhone: 42 }).ok).toBe(true);       // not text = not set
  });

  it("saved values win, env values are the fallback, nothing set shows nothing", () => {
    const env = { phone: "01001234567", email: "jobs@env.example" };
    expect(resolveSupportContact(null, env)).toEqual({ phone: "01001234567", whatsapp: "201001234567", email: "jobs@env.example" });
    expect(resolveSupportContact({ supportPhone: "+971 50 123 4567", supportEmail: "" }, env))
      .toEqual({ phone: "+971 50 123 4567", whatsapp: "971501234567", email: "jobs@env.example" });
    const none = resolveSupportContact(null, {});
    expect(none).toEqual({ phone: "", whatsapp: "", email: "" });
    expect(hasSupportContact(none)).toBe(false);
  });

  it("audit wording names only what changed", () => {
    expect(companySettingsChange({ supportPhone: "", supportEmail: "a@x.com" }, { supportPhone: "0100", supportEmail: "a@x.com" })).toBe("WhatsApp: — → 0100");
    expect(companySettingsChange({}, {})).toBe("");
  });
});

describe("settings file and key (server)", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "opshub-settings-"));
    vi.stubEnv("OPSHUB_DATA_DIR", dir);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });

  it("missing file reads as empty; writes are whole files with no temp left behind", async () => {
    expect(await readSettingsFile()).toEqual({});
    await writeSettingsFile({ company: { supportPhone: "0100 123 4567", supportEmail: "" } });
    expect(JSON.parse(readFileSync(path.join(dir, "settings.json"), "utf8")).company.supportPhone).toBe("0100 123 4567");
    expect(readdirSync(dir)).toEqual(["settings.json"]);
    expect((await readSettingsFile()).company?.supportPhone).toBe("0100 123 4567");
  });

  it("no key (or a short one) turns saving off; a wrong key is refused", () => {
    vi.stubEnv("OPSHUB_SETTINGS_KEY", "");
    expect(settingsKeyConfigured()).toBe(false);
    expect(settingsKeyMatches("anything")).toBe(false);
    vi.stubEnv("OPSHUB_SETTINGS_KEY", "short");
    expect(settingsKeyConfigured()).toBe(false);
    vi.stubEnv("OPSHUB_SETTINGS_KEY", "a-long-enough-key");
    expect(settingsKeyConfigured()).toBe(true);
    expect(settingsKeyMatches("a-long-enough-key")).toBe(true);
    expect(settingsKeyMatches("a-long-enough-keY")).toBe(false);
    expect(settingsKeyMatches(null)).toBe(false);
  });

  it("route: GET is public, POST needs the key and valid fields", async () => {
    vi.stubEnv("OPSHUB_SETTINGS_KEY", "a-long-enough-key");
    const { GET, POST } = await import("@/app/api/settings/company/route");
    const post = (body: unknown, key?: string) => POST(new Request("http://x/api/settings/company", {
      method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", ...(key ? { "x-opshub-settings-key": key } : {}) },
    }) as never);

    const first = await (await GET()).json();
    expect(first.saved).toBeNull();
    expect(first.saving).toBe(true);

    expect((await post({ supportPhone: "0100 123 4567" })).status).toBe(401);
    expect((await post({ supportPhone: "0100 123 4567" }, "wrong-key-wrong-key")).status).toBe(401);
    expect(existsSync(path.join(dir, "settings.json"))).toBe(false);

    const bad = await post({ supportEmail: "nope" }, "a-long-enough-key");
    expect(bad.status).toBe(422);
    expect((await bad.json()).errors.supportEmail).toBeTruthy();

    const ok = await post({ supportPhone: "0100 123 4567", supportEmail: "HR@b.com", updatedBy: "Karim" }, "a-long-enough-key");
    expect(ok.status).toBe(200);
    const after = await (await GET()).json();
    expect(after.contact).toMatchObject({ whatsapp: "201001234567", email: "hr@b.com" });
    expect(after.saved.updatedBy).toBe("Karim");

    vi.stubEnv("OPSHUB_SETTINGS_KEY", "");
    expect((await post({}, "a-long-enough-key")).status).toBe(503);
  });
});
