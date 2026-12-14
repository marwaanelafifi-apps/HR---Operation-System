// Server-side settings file (Phase 8 A1). Node only: imported by route handlers, never by the client.
// One JSON file, `<OPSHUB_DATA_DIR or ./data>/settings.json`, git-ignored and mounted as a Docker
// volume. Writes go to a temp file first and are renamed into place, so a crash never leaves half a file.
// Backend phase: this becomes a `settings` table (key, value JSON, updated_by, updated_at) behind the
// same GET / POST contract.

import { promises as fs } from "node:fs";
import path from "node:path";
import { timingSafeEqual, createHash } from "node:crypto";
import type { CompanySettings } from "@/lib/company-settings";

export type SettingsFile = { company?: CompanySettings };

export function dataDir(): string {
  return process.env.OPSHUB_DATA_DIR?.trim() || path.join(process.cwd(), "data");
}

export function settingsPath(): string {
  return path.join(dataDir(), "settings.json");
}

export async function readSettingsFile(): Promise<SettingsFile> {
  try {
    const raw = await fs.readFile(settingsPath(), "utf8");
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as SettingsFile) : {};
  } catch {
    return {}; // missing or unreadable: callers fall back to the env values
  }
}

export async function writeSettingsFile(next: SettingsFile): Promise<void> {
  const file = settingsPath();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(next, null, 2) + "\n", "utf8");
  await fs.rename(tmp, file);
}

/**
 * The prototype has no server-side session (sign-in lives in the browser), so the server cannot
 * tell who is signed in. Writes therefore also need the server's settings key, OPSHUB_SETTINGS_KEY,
 * which the admin types once per browser session. No key configured = saving is turned off.
 */
export function settingsKeyConfigured(): boolean {
  return (process.env.OPSHUB_SETTINGS_KEY ?? "").trim().length >= 12;
}

export function settingsKeyMatches(given: string | null | undefined): boolean {
  const expected = (process.env.OPSHUB_SETTINGS_KEY ?? "").trim();
  if (expected.length < 12 || !given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
