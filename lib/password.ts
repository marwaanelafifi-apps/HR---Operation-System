// Password hashing — PBKDF2-SHA256 via Web Crypto SubtleCrypto.
// Prototype only. Real backend should use a dedicated KDF (bcrypt/argon2) server-side.
// Plaintext is never persisted; what goes to localStorage is { hash, salt, iterations }.

const ITERATIONS = 100_000;
const KEY_BITS = 256;
const SALT_BYTES = 16;

const enc = new TextEncoder();

function toB64(bytes: Uint8Array | ArrayBuffer): string {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
  return btoa(s);
}

function fromB64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function subtle(): SubtleCrypto {
  const c = (typeof globalThis !== "undefined" && globalThis.crypto) || null;
  if (!c || !c.subtle) throw new Error("Web Crypto not available");
  return c.subtle;
}

function randomSalt(): Uint8Array {
  const out = new Uint8Array(SALT_BYTES);
  (globalThis.crypto ?? ({} as Crypto)).getRandomValues?.(out);
  return out;
}

async function derive(plaintext: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await subtle().importKey("raw", enc.encode(plaintext), { name: "PBKDF2" }, false, ["deriveBits"]);
  const bits = await subtle().deriveBits(
    { name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" },
    key,
    KEY_BITS,
  );
  return toB64(bits);
}

export type PasswordDigest = { hash: string; salt: string; iterations: number };

export async function hashPassword(plaintext: string): Promise<PasswordDigest> {
  const salt = randomSalt();
  const hash = await derive(plaintext, salt, ITERATIONS);
  return { hash, salt: toB64(salt), iterations: ITERATIONS };
}

export async function verifyPassword(plaintext: string, digest: PasswordDigest): Promise<boolean> {
  try {
    const salt = fromB64(digest.salt);
    const candidate = await derive(plaintext, salt, digest.iterations || ITERATIONS);
    // Constant-time comparison over equal-length base64 strings.
    if (candidate.length !== digest.hash.length) return false;
    let diff = 0;
    for (let i = 0; i < candidate.length; i++) diff |= candidate.charCodeAt(i) ^ digest.hash.charCodeAt(i);
    return diff === 0;
  } catch {
    return false;
  }
}
