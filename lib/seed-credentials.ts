// Demo login credentials for one seeded account per role.
// Only PBKDF2-SHA256 digests are stored here (100,000 iterations, 16-byte salt),
// never a plaintext password. Every seeded account must change its password on
// first login (`mustChangePassword: true` in mock-data).
// The shared demo password is handed to testers out of band, not kept in source.

export type SeedCredential = { passwordHash: string; passwordSalt: string; passwordIterations: number };

const ITERATIONS = 100_000;

export const SEED_CREDENTIALS: Record<string, SeedCredential> = {
  "karim-mansour": { passwordHash: "/Y9G8uUC454vMFstfV4aAcaSfmIguRvo6MWN0AjG9jU=", passwordSalt: "j4SV6sFjcpO3zeKuNVjWYQ==", passwordIterations: ITERATIONS },
  "omar-nasser":   { passwordHash: "kUFLPpSCsSQgNVplyj61FDtJxo71bSPgPu/km/BTGkI=", passwordSalt: "2+4xkk9Fs88aXVW5pweGvg==", passwordIterations: ITERATIONS },
  "ahmed-khalil":  { passwordHash: "0Fm8DDogZp7+t4ybd2yN+Gnk/0OF9oWCJIkL/csdNqY=", passwordSalt: "/N8ZWN5mVda1ZtFErgZLlA==", passwordIterations: ITERATIONS },
  "adam-wael":     { passwordHash: "BhF1ZxmOop7uzkg0xMOtthqiwZ3/Tkginc5A9CXbdUU=", passwordSalt: "mrc3/7YmRJCIT0ygA1XzUw==", passwordIterations: ITERATIONS },
  "layla-hassan":  { passwordHash: "qnACihxFUcuSVHMKhmxHRYKnhW02lpC1iAV5HI7GRZY=", passwordSalt: "wtmdr93sg/2ohLmD4MsnKw==", passwordIterations: ITERATIONS },
  "youssef-tarek": { passwordHash: "X1iYovN4zxtJGuLIw7lg9QwBt0MyKF/gsgbJAA2HIgg=", passwordSalt: "14RS8NrM7n/YV34eOlq6kg==", passwordIterations: ITERATIONS },
};
