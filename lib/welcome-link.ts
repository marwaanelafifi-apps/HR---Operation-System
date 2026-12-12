// Welcome / reset link state (public /welcome/[token]). The link is single-use: once a password
// was set through it (welcomeTokenUsedAt), it opens the "already used" screen, never the form.

import type { Employee } from "@/lib/employees-store";

export const WELCOME_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type WelcomeLinkState = "invalid" | "used" | "expired" | "ok";

export function welcomeLinkState(emp: Pick<Employee, "welcomeTokenCreatedAt" | "welcomeTokenUsedAt"> | null, now = Date.now()): WelcomeLinkState {
  if (!emp) return "invalid";
  if (emp.welcomeTokenUsedAt) return "used";
  if (emp.welcomeTokenCreatedAt && now - new Date(emp.welcomeTokenCreatedAt).getTime() > WELCOME_TOKEN_TTL_MS) return "expired";
  return "ok";
}

export const WELCOME_STEPS = ["Verify identity", "Your login details", "Set your password"] as const;
