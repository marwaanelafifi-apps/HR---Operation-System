// Employees — persisted to localStorage, seeded from mock-data

import { employees as SEED_EMPLOYEES } from "@/lib/mock-data";
import { hashPassword, verifyPassword, type PasswordDigest } from "@/lib/password";
import { secureToken } from "@/lib/ids";
import { migratePlaintextPasswords } from "@/lib/password-migration";

const EMPLOYEES_KEY = "opshub_employees";

export type Employee = {
  id: string;
  name: string;
  role: string;
  department: string;
  status: string;
  email: string;
  location: string;  // office/zone label kept for backward compat
  joined: string;
  title?: string;        // Job title e.g. "Senior Broker"
  employeeCode?: string; // HR code e.g. "EMP-001"
  salary?: number;              // Monthly salary in EGP
  showSalaryToEmployee?: boolean; // Admin-controlled: show salary on employee's own profile
  phone?: string;
  address?: string;      // Full residential/work address
  manager?: string;      // Direct manager name
  nationalId?: string;
  birthDate?: string;    // ISO or "Mon YYYY" — age-≥50 leave entitlement rule
  probationEndDate?: string; // ISO date — end of probation period
  probationOutcome?: "Confirmed" | "Extended" | "Let go";
  probationDecidedAt?: string;
  probationDecidedBy?: string;
  probationNotes?: string;
  passwordHash?: string;         // base64 PBKDF2-SHA256 digest
  passwordSalt?: string;         // base64 salt
  passwordIterations?: number;   // iteration count used to produce hash
  passwordSetAt?: string;        // ISO — most recent password change
  /** @deprecated No longer read. "Has a login" is derived from passwordHash; see hasLoginCredential(). */
  hasUserAccount?: boolean;
  photoData?: string;    // base64 data URL — personal photo (typically from the job application)
  idFrontData?: string;  // base64 data URL — national ID front
  idBackData?: string;   // base64 data URL — national ID back
  // Welcome / first-login handshake. The token is a one-time link the candidate verifies with their email or phone
  // and that lets them set their own password. HR never sees the password.
  welcomeToken?: string;
  welcomeTokenCreatedAt?: string;
  welcomeTokenUsedAt?: string;
  mustChangePassword?: boolean;  // Forces /change-password immediately after first successful login.
  createdAt?: string;
  lastSeen?: string;
};

export const ROLES_LIST = ["CEO / Owner", "Finance", "Sales Manager", "Broker", "Operations Admin", "Marketeer"] as const;
export const DEPARTMENTS_LIST = ["Executive", "Finance", "Sales", "Operations", "Marketing"] as const;
export const STATUS_LIST = ["Active", "Inactive"] as const;

// Migrate legacy role names to the canonical set used by permissions/nav
const ROLE_ALIASES: Record<string, string> = {
  "CEO": "CEO / Owner",
  "Finance Analyst": "Finance",
};

// Legacy employee IDs that were removed from the mock set in the user-switcher trim.
const REMOVED_EMPLOYEE_IDS = new Set(["mostafa-raed", "maya-ali", "ibrahim-fouad", "dina-farouk"]);

/** Shape as it may exist in storage: older records can still carry a plaintext password
 *  until migrateLegacyPasswords() runs. Never surfaced through the Employee type. */
type StoredEmployee = Employee & { password?: string };

export function loadEmployees(): Employee[] {
  if (typeof window === "undefined") return SEED_EMPLOYEES as Employee[];
  try {
    const raw = localStorage.getItem(EMPLOYEES_KEY);
    if (!raw) return SEED_EMPLOYEES as Employee[];
    const parsed = JSON.parse(raw) as StoredEmployee[];
    if (parsed.length === 0) return SEED_EMPLOYEES as Employee[];
    let migrated = false;
    const result = parsed
      .filter(e => {
        if (REMOVED_EMPLOYEE_IDS.has(e.id)) { migrated = true; return false; }
        return true;
      })
      .map(e => {
        let updated = e;
        const canonical = ROLE_ALIASES[e.role];
        if (canonical) { migrated = true; updated = { ...updated, role: canonical }; }
        // Seeded demo accounts with no credential yet get the seed's HASHED credential
        // (never plaintext) and must change it on first login.
        if (!updated.passwordHash && updated.password === undefined) {
          const seed = (SEED_EMPLOYEES as Employee[]).find(s => s.id === updated.id);
          if (seed?.passwordHash && seed.passwordSalt) {
            migrated = true;
            updated = {
              ...updated,
              passwordHash: seed.passwordHash,
              passwordSalt: seed.passwordSalt,
              passwordIterations: seed.passwordIterations,
              mustChangePassword: true,
            };
          }
        }
        return updated;
      });
    if (migrated) saveEmployees(result);
    return result;
  } catch { return SEED_EMPLOYEES as Employee[]; }
}

export function saveEmployees(emps: Employee[]) {
  localStorage.setItem(EMPLOYEES_KEY, JSON.stringify(emps));
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
}

/** Auto-generate next available EMP-XXX code based on existing employees. */
export function generateEmployeeCode(): string {
  const emps = loadEmployees();
  const nums = emps
    .map(e => e.employeeCode?.match(/^EMP-(\d+)$/)?.[1])
    .filter(Boolean)
    .map(Number);
  const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
  return `EMP-${String(next).padStart(3, "0")}`;
}

export function addEmployee(data: Omit<Employee, "id">): Employee {
  const emps = loadEmployees();
  const base = slugify(data.name);
  let id = base;
  let i = 2;
  while (emps.find(e => e.id === id)) id = `${base}-${i++}`;
  const emp: Employee = { ...data, id, createdAt: new Date().toISOString() };
  saveEmployees([...emps, emp]);
  return emp;
}

export function updateEmployee(id: string, changes: Partial<Omit<Employee, "id">>) {
  const emps = loadEmployees().map(e => e.id === id ? { ...e, ...changes } : e);
  saveEmployees(emps);
}

/** True when the employee can sign in, i.e. a password digest is stored. */
export function hasLoginCredential(emp: Employee): boolean {
  return !!(emp.passwordHash && emp.passwordSalt);
}

let legacyMigration: Promise<void> | null = null;

/** Hashes any plaintext password still in storage (from older builds), then deletes the plaintext.
 *  Safe to call repeatedly; runs on app start and before every sign-in. */
export function migrateLegacyPasswords(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (legacyMigration) return legacyMigration;
  legacyMigration = (async () => {
    let stored: StoredEmployee[];
    try { stored = JSON.parse(localStorage.getItem(EMPLOYEES_KEY) ?? "[]") as StoredEmployee[]; }
    catch { return; }
    if (!stored.some(e => e.password !== undefined)) return;
    const { records } = await migratePlaintextPasswords(stored);
    // Re-read and merge only credential fields, so writes made while hashing are not lost.
    const migratedById = new Map(records.map(r => [r.id, r]));
    const latest = JSON.parse(localStorage.getItem(EMPLOYEES_KEY) ?? "[]") as StoredEmployee[];
    saveEmployees(latest.map(e => {
      const m = migratedById.get(e.id);
      if (e.password === undefined || !m) return e;
      const clean: StoredEmployee = { ...e };
      delete clean.password;
      return {
        ...clean,
        passwordHash: m.passwordHash, passwordSalt: m.passwordSalt,
        passwordIterations: m.passwordIterations, passwordSetAt: m.passwordSetAt,
        mustChangePassword: m.mustChangePassword,
      };
    }));
  })().finally(() => { legacyMigration = null; });
  return legacyMigration;
}

/** Hash the given plaintext and store the digest on the employee. Clears any legacy plaintext. */
export async function setEmployeePassword(id: string, plaintext: string): Promise<void> {
  const digest = await hashPassword(plaintext);
  const emps = (loadEmployees() as StoredEmployee[]).map(e => {
    if (e.id !== id) return e;
    const updated: StoredEmployee = {
      ...e,
      passwordHash: digest.hash,
      passwordSalt: digest.salt,
      passwordIterations: digest.iterations,
      passwordSetAt: new Date().toISOString(),
    };
    delete updated.password;
    return updated;
  });
  saveEmployees(emps);
}

// ── Welcome / first-login handshake ──────────────────────────────────────────

/** Single-use welcome / reset token from the Web Crypto CSPRNG (see lib/ids.ts). */
function randomWelcomeToken(): string {
  return secureToken("welcome", 24);
}

/** Creates a fresh single-use welcome token for an employee and returns it. Invalidates any prior token.
 *  Also ensures mustChangePassword is set — a welcome link always implies "first-time credential setup". */
export function generateWelcomeToken(employeeId: string): string | null {
  const emps = loadEmployees();
  const emp = emps.find(e => e.id === employeeId);
  if (!emp) return null;
  const token = randomWelcomeToken();
  saveEmployees(emps.map(e => e.id === employeeId ? {
    ...e,
    welcomeToken: token,
    welcomeTokenCreatedAt: new Date().toISOString(),
    welcomeTokenUsedAt: undefined,
    mustChangePassword: true,
  } : e));
  return token;
}

export const WELCOME_TOKEN_TTL_DAYS = 7;

export function getEmployeeByWelcomeToken(token: string): Employee | null {
  return loadEmployees().find(e => e.welcomeToken === token) ?? null;
}

/** True when a welcome token exists but its creation timestamp is older than the TTL. */
export function isWelcomeTokenExpired(emp: Employee): boolean {
  if (!emp.welcomeTokenCreatedAt) return false;
  const ageMs = Date.now() - new Date(emp.welcomeTokenCreatedAt).getTime();
  return ageMs > WELCOME_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;
}

/** Full-access "reissue" path: new token. The candidate will set their own password on the welcome page. */
export function resendWelcomeToken(employeeId: string): string | null {
  return generateWelcomeToken(employeeId);
}

/** Marks the token as used (one-time view semantics). */
export function markWelcomeTokenUsed(token: string) {
  const emps = loadEmployees();
  const emp = emps.find(e => e.welcomeToken === token);
  if (!emp) return;
  saveEmployees(emps.map(e => e.id === emp.id ? { ...e, welcomeTokenUsedAt: new Date().toISOString() } : e));
}

export function deleteEmployee(id: string) {
  saveEmployees(loadEmployees().filter(e => e.id !== id));
}

// ── Session with TTL ─────────────────────────────────────────────────────────

const SESSION_KEY = "opshub_session";
const DEFAULT_TTL_HOURS = 8;
const REMEMBER_TTL_DAYS = 30;

type SessionBlob = { employeeId: string; expiresAt: string };

function readSessionBlob(): SessionBlob | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  // Legacy: used to be a bare employeeId string. Migrate to a default-TTL blob.
  if (!raw.startsWith("{")) {
    const blob: SessionBlob = {
      employeeId: raw,
      expiresAt: new Date(Date.now() + DEFAULT_TTL_HOURS * 60 * 60 * 1000).toISOString(),
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(blob));
    return blob;
  }
  try { return JSON.parse(raw) as SessionBlob; } catch { return null; }
}

export function setSession(employeeId: string, rememberMe = false) {
  if (typeof window === "undefined") return;
  const ttlMs = rememberMe
    ? REMEMBER_TTL_DAYS * 24 * 60 * 60 * 1000
    : DEFAULT_TTL_HOURS * 60 * 60 * 1000;
  const blob: SessionBlob = {
    employeeId,
    expiresAt: new Date(Date.now() + ttlMs).toISOString(),
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(blob));
}

/** Returns the current employee id, or null when the session is missing or expired. Clears expired sessions. */
export function getSession(): string | null {
  const blob = readSessionBlob();
  if (!blob) return null;
  if (new Date(blob.expiresAt).getTime() <= Date.now()) {
    clearSession();
    return null;
  }
  return blob.employeeId;
}

export function getSessionExpiry(): Date | null {
  const blob = readSessionBlob();
  if (!blob) return null;
  const d = new Date(blob.expiresAt);
  return isNaN(d.getTime()) ? null : d;
}

export function clearSession() {
  if (typeof window !== "undefined") localStorage.removeItem(SESSION_KEY);
}

// ── Authentication ───────────────────────────────────────────────────────────

/** Verify an email/password pair against the stored PBKDF2 digest. Plaintext is never compared. */
export async function authenticateUser(email: string, password: string): Promise<Employee | null> {
  await migrateLegacyPasswords();
  const emp = loadEmployees().find(e =>
    hasLoginCredential(e) &&
    e.email?.toLowerCase() === email.toLowerCase(),
  );
  if (!emp?.passwordHash || !emp.passwordSalt) return null;
  const digest: PasswordDigest = {
    hash: emp.passwordHash,
    salt: emp.passwordSalt,
    iterations: emp.passwordIterations ?? 100_000,
  };
  return (await verifyPassword(password, digest)) ? emp : null;
}
