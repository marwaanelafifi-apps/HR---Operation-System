import { NextRequest, NextResponse } from "next/server";
import { companySettingsChange, resolveSupportContact, validateCompanySettings, type CompanySettings } from "@/lib/company-settings";
import { readSettingsFile, settingsKeyConfigured, settingsKeyMatches, writeSettingsFile } from "@/lib/server/settings-file";

// Company settings (Phase 8 A1): the support contact for public pages.
// GET  — public; what the footer and "contact HR" lines show (saved value, else the env fallback).
// POST — Settings › Company. Needs the server's settings key (header `x-opshub-settings-key`);
//        the tab itself is shown only to users_manage. See lib/server/settings-file.ts.

export const dynamic = "force-dynamic";

const ENV = { phone: process.env.NEXT_PUBLIC_SUPPORT_PHONE ?? "", email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "" };

export async function GET() {
  const file = await readSettingsFile();
  const saved = file.company ?? null;
  return NextResponse.json({
    contact: resolveSupportContact(saved, ENV),
    saved: saved ? { supportPhone: saved.supportPhone, supportEmail: saved.supportEmail, updatedAt: saved.updatedAt, updatedBy: saved.updatedBy } : null,
    fallback: ENV,
    saving: settingsKeyConfigured(),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  if (!settingsKeyConfigured()) {
    return NextResponse.json({ error: "Saving is turned off on this server. Whoever runs it must set OPSHUB_SETTINGS_KEY (12 characters or more) and restart." }, { status: 503 });
  }
  if (!settingsKeyMatches(req.headers.get("x-opshub-settings-key"))) {
    return NextResponse.json({ error: "The settings key is not right. Ask whoever runs the server for it." }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { supportPhone?: unknown; supportEmail?: unknown; updatedBy?: unknown } | null;
  if (!body) return NextResponse.json({ error: "Send supportPhone and supportEmail as JSON." }, { status: 400 });
  const checked = validateCompanySettings(body);
  if (!checked.ok) return NextResponse.json({ error: "Check the highlighted fields.", errors: checked.errors }, { status: 422 });

  const file = await readSettingsFile();
  const before = file.company ?? { supportPhone: "", supportEmail: "" };
  const next: CompanySettings = {
    ...checked.value,
    updatedAt: new Date().toISOString(),
    updatedBy: typeof body.updatedBy === "string" ? body.updatedBy.slice(0, 80) : undefined,
  };
  try {
    await writeSettingsFile({ ...file, company: next });
  } catch {
    return NextResponse.json({ error: "The server could not save the settings file. Check that its data folder is writable." }, { status: 500 });
  }
  return NextResponse.json({ saved: next, change: companySettingsChange(before, next), contact: resolveSupportContact(next, ENV) });
}
