// Identifier and token helpers.
// - `secureToken` is for anything that grants access when someone holds it
//   (welcome / password-reset links, application links, exam links).
//   It always uses the Web Crypto CSPRNG and throws if that is unavailable,
//   so a predictable token is never produced silently.
// - `uid` is for record ids that only need to be unique, not secret.

/** Unambiguous alphabet: no 0/O/1/I/L, so tokens survive being read aloud or retyped. */
const TOKEN_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function cryptoApi(): Crypto {
  const c = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (!c || typeof c.getRandomValues !== "function") {
    throw new Error("Secure random generator (crypto.getRandomValues) is not available");
  }
  return c;
}

/**
 * Cryptographically random token, e.g. `secureToken("welcome")` → `welcome-K7Q2…`.
 * Uses rejection sampling so every character is uniformly distributed.
 */
export function secureToken(prefix: string, length = 24): string {
  const c = cryptoApi();
  const n = TOKEN_ALPHABET.length;
  const limit = 256 - (256 % n); // largest multiple of n below 256
  let out = "";
  while (out.length < length) {
    const bytes = new Uint8Array(length * 2);
    c.getRandomValues(bytes);
    for (let i = 0; i < bytes.length && out.length < length; i++) {
      if (bytes[i] < limit) out += TOKEN_ALPHABET[bytes[i] % n];
    }
  }
  return prefix ? `${prefix}-${out}` : out;
}

/** Unique (non-secret) record id, e.g. `uid("deal")` → `deal-1733400000000-3f9a1c`. */
export function uid(prefix?: string): string {
  const c = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  let rand: string;
  if (c && typeof c.randomUUID === "function") {
    rand = c.randomUUID().replace(/-/g, "").slice(0, 8);
  } else {
    rand = Math.random().toString(36).slice(2, 10);
  }
  const body = `${Date.now()}-${rand}`;
  return prefix ? `${prefix}-${body}` : body;
}
