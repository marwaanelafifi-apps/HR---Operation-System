"use client";

import { useEffect, useMemo, useState } from "react";
import { Server } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { SaveBar } from "@/components/admin/shared/save-bar";
import { useUnsavedGuard } from "@/components/admin/shared/unsaved-guard";
import { publishSupportContact } from "@/components/public/support-contact";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { WAIcon } from "@/components/ui/wa-icon";
import { logAuditEvent } from "@/lib/audit-log";
import {
  companySettingsChange, resolveSupportContact, validateCompanySettings,
  type CompanySettings, type CompanySettingsErrors, type SupportContactInfo,
} from "@/lib/company-settings";
import { fmtDateGB, fmtTimeShort } from "@/lib/format";

type Loaded = {
  saved: CompanySettings | null;
  fallback: { phone: string; email: string };
  saving: boolean;
};

const KEY_STORE = "opshub_settings_key"; // sessionStorage: typed once per browser session, never in localStorage

/**
 * Settings › Company (Phase 8 A1): the support WhatsApp number and email on the public pages.
 * Saved on the server (data/settings.json), not in this browser, so candidates' phones see it.
 */
export function CompanyTab() {
  const identity = useIdentity();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [key, setKey] = useState("");
  const [errors, setErrors] = useState<CompanySettingsErrors & { key?: string }>({});
  const [saveError, setSaveError] = useState("");
  const [busy, setBusy] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    try { setKey(window.sessionStorage.getItem(KEY_STORE) ?? ""); } catch { /* private mode */ }
    fetch("/api/settings/company", { cache: "no-store" })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Loaded) => {
        setLoaded(d);
        setPhone(d.saved?.supportPhone ?? "");
        setEmail(d.saved?.supportEmail ?? "");
      })
      .catch(() => setLoadError("The server's settings could not be read. Reload the page to try again."));
  }, []);

  const dirty = !!loaded && (phone.trim() !== (loaded.saved?.supportPhone ?? "") || email.trim().toLowerCase() !== (loaded.saved?.supportEmail ?? ""));
  useUnsavedGuard(dirty);
  const preview: SupportContactInfo = useMemo(
    () => resolveSupportContact({ supportPhone: phone, supportEmail: email }, loaded?.fallback ?? {}),
    [phone, email, loaded],
  );

  async function save() {
    setSaveError(""); setJustSaved(false);
    const checked = validateCompanySettings({ supportPhone: phone, supportEmail: email });
    const keyError = key.trim() ? undefined : "Enter the server's settings key.";
    if (!checked.ok || keyError) {
      setErrors({ ...(checked.ok ? {} : checked.errors), key: keyError });
      setTimeout(() => document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(), 0);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const res = await fetch("/api/settings/company", {
        method: "POST",
        headers: { "content-type": "application/json", "x-opshub-settings-key": key.trim() },
        body: JSON.stringify({ ...checked.value, updatedBy: identity.employeeName }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) setErrors({ key: data.error ?? "The settings key is not right." });
        else if (res.status === 422 && data.errors) setErrors(data.errors);
        else setSaveError(data.error ?? "The settings were not saved. Try again.");
        return;
      }
      try { window.sessionStorage.setItem(KEY_STORE, key.trim()); } catch { /* not remembered */ }
      const before = loaded?.saved ?? { supportPhone: "", supportEmail: "" };
      setLoaded(l => (l ? { ...l, saved: data.saved } : l));
      setPhone(data.saved.supportPhone); setEmail(data.saved.supportEmail);
      publishSupportContact(data.contact);
      logAuditEvent({
        category: "admin", action: "company_settings_changed", actorId: identity.employeeId, actorName: identity.employeeName,
        subjectName: "Support contact", description: "Support contact for public pages changed",
        details: companySettingsChange(before, data.saved) || "No change",
      });
      setJustSaved(true);
    } catch {
      setSaveError("The server could not be reached. Nothing was saved.");
    } finally {
      setBusy(false);
    }
  }

  function discard() {
    setPhone(loaded?.saved?.supportPhone ?? "");
    setEmail(loaded?.saved?.supportEmail ?? "");
    setErrors({}); setSaveError(""); setJustSaved(false);
  }

  if (loadError) return <p role="alert" className="text-sm text-danger-700 dark:text-rose-300">{loadError}</p>;
  if (!loaded) return <div className="max-w-2xl space-y-3" aria-busy="true"><Skeleton className="h-6 w-56" /><Skeleton className="h-28 w-full" /></div>;

  const saved = loaded.saved;
  return (
    <div className="max-w-2xl space-y-6">
      <Section title="Support contact" description="Shown in the footer of the sign-in, application, exam and welcome pages, and wherever they say to contact HR. Leave both empty to show no contact.">
        <form className="grid gap-4 sm:grid-cols-2" noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
          <FormField label="Support WhatsApp number" htmlFor="co-phone" error={errors.supportPhone}
            help={loaded.fallback.phone && !phone.trim() ? `Empty: the server's default ${loaded.fallback.phone} is shown.` : "With the country code, or an Egyptian number like 0100 123 4567."}>
            <Input id="co-phone" type="tel" inputMode="tel" autoComplete="off" value={phone} onChange={e => { setPhone(e.target.value); setJustSaved(false); }}
              placeholder="+20 100 123 4567" aria-invalid={!!errors.supportPhone} aria-describedby={errors.supportPhone ? "co-phone-error" : "co-phone-help"} />
          </FormField>
          <FormField label="Support email" htmlFor="co-email" error={errors.supportEmail}
            help={loaded.fallback.email && !email.trim() ? `Empty: the server's default ${loaded.fallback.email} is shown.` : "Optional."}>
            <Input id="co-email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} value={email}
              onChange={e => { setEmail(e.target.value); setJustSaved(false); }} placeholder="hr@company.com"
              aria-invalid={!!errors.supportEmail} aria-describedby={errors.supportEmail ? "co-email-error" : "co-email-help"} />
          </FormField>
          <FormField label="Server settings key" htmlFor="co-key" error={errors.key} className="sm:col-span-2"
            help="Ask whoever runs the server (OPSHUB_SETTINGS_KEY). Remembered in this browser tab only.">
            <Input id="co-key" type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} className="sm:max-w-xs"
              aria-invalid={!!errors.key} aria-describedby={errors.key ? "co-key-error" : "co-key-help"} />
          </FormField>
          <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
        </form>

        <div className="mt-5 rounded-md border border-border bg-surface-inset px-4 py-3">
          <p className="text-xs font-medium text-muted">Public pages will show</p>
          <p className="mt-1 text-sm text-primary">
            {preview.whatsapp || preview.email ? (
              <>Need help?{" "}
                {preview.whatsapp && <span className="inline-flex items-center gap-1 font-medium text-link"><WAIcon className="h-3.5 w-3.5" /> WhatsApp HR</span>}
                {preview.whatsapp && preview.email && " or "}
                {preview.email && <span className="font-medium text-link">{preview.email}</span>}.</>
            ) : <span className="text-secondary">No contact line (nothing is set).</span>}
          </p>
        </div>

        <p className="mt-4 flex items-start gap-2 text-xs text-muted">
          <Server className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Saved on the server, not in this browser.
            {saved?.updatedAt ? ` Last changed ${fmtDateGB(saved.updatedAt)}, ${fmtTimeShort(saved.updatedAt)}${saved.updatedBy ? ` by ${saved.updatedBy}` : ""}.` : " Not changed yet."}
            {!loaded.saving && " Saving is turned off on this server until OPSHUB_SETTINGS_KEY is set."}
          </span>
        </p>
      </Section>

      <SaveBar dirty={dirty} saved={justSaved && !dirty} error={saveError} onSave={() => void save()} onDiscard={discard}
        saveLabel={busy ? "Saving…" : "Save contact"} note="Changes show on public pages right away." />
    </div>
  );
}
