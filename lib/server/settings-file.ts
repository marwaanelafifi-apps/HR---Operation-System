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
 * which the admin types once per browser session. No usable key configured = saving is turned off.
 *
 * Temporary until the backend phase (decision 2026-12-15), then retired for a server session check.
 * The key is server-only: it is read here at run time and must never be a NEXT_PUBLIC_ variable
 * (those are inlined into the browser bundle). If a NEXT_PUBLIC_ copy exists, saving is turned off.
 * It must be long and random: at least SETTINGS_KEY_MIN_LENGTH characters, at least
 * SETTINGS_KEY_MIN_DISTINCT different characters, and no placeholder words. Generate one with:
 *   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
 */
export const SETTINGS_KEY_MIN_LENGTH = 32;
export const SETTINGS_KEY_MIN_DISTINCT = 10;
const PLACEHOLDER_WORDS = ["changeme", "change-me", "change_me", "password", "example", "placeholder", "your-key", "yourkey"];
export const SETTINGS_KEY_GENERATE = `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`;

/** Why a configured key is not usable, or null when it is. Never returns the key itself. */
export function settingsKeyProblem(key: string, env: Record<string, string | undefined> = process.env): string | null {
  if (Object.keys(env).some(k => k.startsWith("NEXT_PUBLIC_") && k.includes("SETTINGS_KEY") && (env[k] ?? "").trim())) {
    return "a NEXT_PUBLIC_ copy of the settings key is set; it would be sent to every browser. Remove it.";
  }
  const k = key.trim();
  if (!k) return "OPSHUB_SETTINGS_KEY is not set.";
  if (k.length < SETTINGS_KEY_MIN_LENGTH) return `OPSHUB_SETTINGS_KEY is shorter than ${SETTINGS_KEY_MIN_LENGTH} characters.`;
  if (new Set(k).size < SETTINGS_KEY_MIN_DISTINCT) return "OPSHUB_SETTINGS_KEY is not random enough (too few different characters).";
  const lower = k.toLowerCase();
  if (PLACEHOLDER_WORDS.some(w => lower.includes(w))) return "OPSHUB_SETTINGS_KEY looks like a placeholder, not a random key.";
  return null;
}

let warned = "";
function configuredKey(): string | null {
  const key = process.env.OPSHUB_SETTINGS_KEY ?? "";
  const problem = settingsKeyProblem(key);
  if (problem && key.trim() && warned !== problem) {
    warned = problem;
    console.warn(`[opshub] Saving settings is off: ${problem} Generate one with: ${SETTINGS_KEY_GENERATE}`);
  }
  return problem ? null : key.trim();
}

export function settingsKeyConfigured(): boolean {
  return configuredKey() !== null;
}

export function settingsKeyMatches(given: string | null | undefined): boolean {
  const expected = configuredKey();
  if (!expected || !given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
