"use client";

import { useEffect, useState } from "react";
import { WAIcon } from "@/components/ui/wa-icon";
import { SUPPORT_EMAIL, SUPPORT_PHONE } from "@/lib/brand";
import { hasSupportContact, resolveSupportContact, type SupportContactInfo } from "@/lib/company-settings";

/**
 * The support contact for public pages (Phase 8 A1). It is read from the server
 * (`GET /api/settings/company`, Settings › Company), because candidates open these pages on their own
 * devices. Until the answer arrives, and if the server cannot be reached, the build-time env values
 * are used. Nothing configured = nothing shown (no invented contact).
 */
const ENV_CONTACT = resolveSupportContact(null, { phone: SUPPORT_PHONE, email: SUPPORT_EMAIL });
let cached: SupportContactInfo | null = null;
let inflight: Promise<SupportContactInfo> | null = null;
const listeners = new Set<(c: SupportContactInfo) => void>();

function fetchContact(): Promise<SupportContactInfo> {
  inflight ??= fetch("/api/settings/company", { cache: "no-store" })
    .then(r => (r.ok ? r.json() : null))
    .then((d: { contact?: SupportContactInfo } | null) => d?.contact ?? ENV_CONTACT)
    .catch(() => ENV_CONTACT)
    .then(c => { cached = c; inflight = null; return c; });
  return inflight;
}

/** Settings › Company calls this after a save so open pages show the new contact at once. */
export function publishSupportContact(c: SupportContactInfo) {
  cached = c;
  listeners.forEach(l => l(c));
}

export function useSupportContact(): SupportContactInfo {
  const [contact, setContact] = useState<SupportContactInfo>(cached ?? ENV_CONTACT);
  useEffect(() => {
    listeners.add(setContact);
    if (cached) setContact(cached);
    else void fetchContact().then(setContact);
    return () => { listeners.delete(setContact); };
  }, []);
  return contact;
}

const LINK = "inline-flex items-center gap-1 font-medium text-link underline-offset-4 hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 rounded-sm";

/** "WhatsApp HR or hr@company.com", or nothing when no contact is configured. */
export function HRContactLinks({ prefix = " " }: { prefix?: string }) {
  const c = useSupportContact();
  if (!hasSupportContact(c)) return null;
  return (
    <>
      {prefix}
      {c.whatsapp && (
        <a href={`https://wa.me/${c.whatsapp}`} target="_blank" rel="noopener noreferrer" className={LINK}>
          <WAIcon className="h-3.5 w-3.5" /> WhatsApp HR
        </a>
      )}
      {c.whatsapp && c.email && " or "}
      {c.email && <a href={`mailto:${c.email}`} className={LINK}>{c.email}</a>}
    </>
  );
}

/** Footer line: "Need help? WhatsApp HR or hr@…". Renders nothing when no contact is configured. */
export function SupportContact({ lead = "Need help?", className }: { lead?: string; className?: string }) {
  const c = useSupportContact();
  if (!hasSupportContact(c)) return null;
  return <p className={className}>{lead}<HRContactLinks />.</p>;
}
