// Company settings (Phase 8 A1): the support contact shown on public pages (footer and every
// "contact HR" line). The first setting stored on the SERVER, not in the browser: candidates open
// the public pages on their own devices, where an admin's localStorage does not exist.
// Pure rules here (shared by the route handler and the Settings › Company tab); the file store is
// lib/server/settings-file.ts and the API is app/api/settings/company/route.ts.

import { toWhatsAppNumber } from "@/lib/format";

export type CompanySettings = {
  supportPhone: string;   // as typed by the admin; opened in WhatsApp through toWhatsAppNumber
  supportEmail: string;
  updatedAt?: string;
  updatedBy?: string;     // name the browser sent; not verified by the server (prototype, see docs)
};

export const EMPTY_COMPANY_SETTINGS: CompanySettings = { supportPhone: "", supportEmail: "" };

/** What a public page needs: digits for wa.me and an email, each empty when not set. */
export type SupportContactInfo = { whatsapp: string; phone: string; email: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_EMAIL_LENGTH = 120;

export type CompanySettingsErrors = Partial<Record<"supportPhone" | "supportEmail", string>>;

/** Trims and checks what the admin typed. Both fields are optional; empty means "not set". */
export function validateCompanySettings(input: { supportPhone?: unknown; supportEmail?: unknown }):
  { ok: true; value: Pick<CompanySettings, "supportPhone" | "supportEmail"> } | { ok: false; errors: CompanySettingsErrors } {
  const phone = typeof input.supportPhone === "string" ? input.supportPhone.trim() : "";
  const email = typeof input.supportEmail === "string" ? input.supportEmail.trim() : "";
  const errors: CompanySettingsErrors = {};
  if (phone) {
    const wa = toWhatsAppNumber(phone);
    if (!/^[\d\s+()-]+$/.test(phone) || !wa || wa.length < 10 || wa.length > 15) {
      errors.supportPhone = "Enter a WhatsApp number with its country code, like +20 100 123 4567 or 0100 123 4567.";
    }
  }
  if (email && (email.length > MAX_EMAIL_LENGTH || !EMAIL_RE.test(email))) {
    errors.supportEmail = "Enter an email like hr@example.com.";
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { supportPhone: phone, supportEmail: email.toLowerCase() } };
}

/**
 * The contact the public pages show: each saved field wins, the build-time env value
 * (NEXT_PUBLIC_SUPPORT_PHONE / _EMAIL) is the fallback, and nothing set means nothing shown.
 */
export function resolveSupportContact(saved: Partial<CompanySettings> | null | undefined, env: { phone?: string; email?: string }): SupportContactInfo {
  const phone = (saved?.supportPhone || env.phone || "").trim();
  const email = (saved?.supportEmail || env.email || "").trim();
  return { phone, whatsapp: toWhatsAppNumber(phone) ?? "", email };
}

export function hasSupportContact(c: SupportContactInfo): boolean {
  return !!(c.whatsapp || c.email);
}

/** Audit wording: "WhatsApp: — → +20 100…; email: hr@a.com → hr@b.com" (only what changed). */
export function companySettingsChange(before: Partial<CompanySettings>, after: Partial<CompanySettings>): string {
  const parts: string[] = [];
  const show = (v?: string) => (v ? v : "—");
  if ((before.supportPhone ?? "") !== (after.supportPhone ?? "")) parts.push(`WhatsApp: ${show(before.supportPhone)} → ${show(after.supportPhone)}`);
  if ((before.supportEmail ?? "") !== (after.supportEmail ?? "")) parts.push(`email: ${show(before.supportEmail)} → ${show(after.supportEmail)}`);
  return parts.join("; ");
}
