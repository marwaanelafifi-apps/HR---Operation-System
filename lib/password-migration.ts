// One-way migration from legacy plaintext passwords to PBKDF2 digests.
// Pure (no storage access) so it can be unit-tested; employees-store wires it to localStorage.

import { hashPassword, type PasswordDigest } from "./password";

export type LegacyCredentialRecord = {
  /** Legacy plaintext password. Must never survive a migration pass. */
  password?: string;
  passwordHash?: string;
  passwordSalt?: string;
  passwordIterations?: number;
  passwordSetAt?: string;
  mustChangePassword?: boolean;
};

export type MigrationResult<T> = { records: T[]; migrated: number };

/**
 * Returns copies of `records` with every plaintext `password` removed.
 * - Plaintext + no digest → hashed; the user must change it on next login,
 *   because a plaintext password may have been exposed.
 * - Plaintext + existing digest → the stale plaintext is just dropped.
 * Records without plaintext are returned unchanged (same object).
 */
export async function migratePlaintextPasswords<T extends LegacyCredentialRecord>(
  records: T[],
  hash: (plaintext: string) => Promise<PasswordDigest> = hashPassword,
  now: () => string = () => new Date().toISOString(),
): Promise<MigrationResult<T>> {
  let migrated = 0;
  const out = await Promise.all(records.map(async (r): Promise<T> => {
    if (r.password === undefined) return r;
    migrated++;
    const rest: T = { ...r };
    delete rest.password;
    if ((rest.passwordHash && rest.passwordSalt) || !r.password) return rest;
    const d = await hash(r.password);
    return {
      ...rest,
      passwordHash: d.hash,
      passwordSalt: d.salt,
      passwordIterations: d.iterations,
      passwordSetAt: rest.passwordSetAt ?? now(),
      mustChangePassword: true,
    };
  }));
  return { records: out, migrated };
}
