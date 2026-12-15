// WhatsApp welcome-invite message for newly-onboarded employees.
// Keep WhatsApp formatting: *bold*, _italic_.

const COMPANY = "B Investment";

export interface WelcomeMessageInput {
  firstName: string;
  jobTitle?: string;
  welcomeLink: string;
}

/** Builds the WhatsApp welcome message. When jobTitle is empty, the "as {jobTitle}" phrase is dropped cleanly. */
export function buildWelcomeMessage({ firstName, jobTitle, welcomeLink }: WelcomeMessageInput): string {
  const first = (firstName || "").trim().split(/\s+/)[0] || firstName || "there";
  const title = (jobTitle || "").trim();

  const roleClause = title ? ` as *${title}*` : "";
  return [
    `🎉 Welcome to the ${COMPANY} team, *${first}*!`,
    "",
    `We're delighted to have you join us${roleClause}. Your employee profile is ready, and the next step is to activate your account.`,
    "",
    "*How to get started:*",
    "1. Open your personal link below",
    "2. Verify using the email or phone number from your application",
    "3. Your login details will appear on screen. Please save them somewhere safe",
    "",
    "👇 Your personal link:",
    welcomeLink,
    "",
    "🔒 _For your security, this link works only once._ If it doesn't open, just reply to this message and our HR team will send you a new one.",
    "",
    "We look forward to working with you!",
    `*The ${COMPANY} HR Team*`,
  ].join("\n");
}

export interface ResetMessageInput {
  firstName: string;
  resetLink: string;
  /** Human-readable expiry, e.g. "Friday, 12 December". */
  expiresOn: string;
}

/** WhatsApp message for an admin-issued password reset link. Never includes a password. */
export function buildResetMessage({ firstName, resetLink, expiresOn }: ResetMessageInput): string {
  const first = (firstName || "").trim().split(/\s+/)[0] || "there";
  return [
    `Hi *${first}*,`,
    "",
    `Here is your OpsHub password reset link for ${COMPANY}:`,
    resetLink,
    "",
    `The link works once and expires on ${expiresOn}.`,
    "🔒 _Don't share this link with anyone._ If you didn't ask for a reset, reply to this message.",
    "",
    `*The ${COMPANY} HR Team*`,
  ].join("\n");
}
