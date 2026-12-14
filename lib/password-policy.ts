// Password complexity policy. Prototype — enforced on the client.

export const MIN_LENGTH = 8;

// A short list of top-leaked passwords. Not exhaustive — real deployments should pull from HIBP.
const COMMON = new Set([
  "password", "password1", "password123", "123456", "12345678", "123456789", "qwerty", "qwerty123",
  "abc123", "letmein", "welcome", "welcome1", "admin", "admin123", "iloveyou", "monkey", "dragon",
  "master", "football", "baseball", "sunshine", "princess", "shadow", "superman", "batman",
  "trustno1", "passw0rd", "p@ssword", "p@ssw0rd", "changeme", "default", "login",
  "binvestment", "binvestment1", "opshub", "opshub123",
]);

export type PasswordIssue =
  | "length"
  | "uppercase"
  | "lowercase"
  | "digit"
  | "common"
  | "whitespace";

export type PasswordStrength = {
  score: 0 | 1 | 2 | 3 | 4;        // 0 very weak, 4 strong
  issues: PasswordIssue[];          // what's missing to meet the minimum bar
  meetsMinimum: boolean;            // all baseline rules pass
  label: string;                    // UI label
};

export function scorePassword(pw: string): PasswordStrength {
  const issues: PasswordIssue[] = [];
  if (pw.length < MIN_LENGTH) issues.push("length");
  if (!/[A-Z]/.test(pw)) issues.push("uppercase");
  if (!/[a-z]/.test(pw)) issues.push("lowercase");
  if (!/\d/.test(pw)) issues.push("digit");
  if (/\s/.test(pw)) issues.push("whitespace");
  if (COMMON.has(pw.toLowerCase())) issues.push("common");

  const meetsMinimum = issues.length === 0;

  // Simple score: baseline + bonuses for length/variety.
  let score = 0;
  if (pw.length >= MIN_LENGTH) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (pw.length >= 14) score = Math.min(4, score + 1);
  if (COMMON.has(pw.toLowerCase())) score = 0;
  if (/\s/.test(pw)) score = Math.min(score, 1);
  const clamped = Math.max(0, Math.min(4, score)) as 0 | 1 | 2 | 3 | 4;

  const labels: Record<0 | 1 | 2 | 3 | 4, string> = {
    0: "Very weak", 1: "Weak", 2: "Fair", 3: "Good", 4: "Strong",
  };

  return { score: clamped, issues, meetsMinimum, label: labels[clamped] };
}

export function describeIssue(issue: PasswordIssue): string {
  switch (issue) {
    case "length":     return `At least ${MIN_LENGTH} characters`;
    case "uppercase":  return "One uppercase letter (A–Z)";
    case "lowercase":  return "One lowercase letter (a–z)";
    case "digit":      return "One digit (0–9)";
    case "whitespace": return "No spaces";
    case "common":     return "Not a commonly-used password";
  }
}

/** The policy as a live checklist: every requirement, met or not (the change / welcome forms). */
export const PASSWORD_RULES: PasswordIssue[] = ["length", "uppercase", "lowercase", "digit", "whitespace", "common"];

export function passwordChecklist(pw: string): { key: PasswordIssue; label: string; met: boolean }[] {
  const { issues } = scorePassword(pw);
  // Nothing ticks before there is input. "Not common" is judged only on a full-length password:
  // "a" is not a password anyone can call uncommon (Phase 8 A5).
  return PASSWORD_RULES.map(key => {
    const judged = key === "common" ? pw.length >= MIN_LENGTH : pw.length > 0;
    return { key, label: describeIssue(key), met: judged && !issues.includes(key) };
  });
}
