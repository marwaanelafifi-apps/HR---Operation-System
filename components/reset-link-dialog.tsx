"use client";

import { useEffect, useId, useState } from "react";
import { Check, Copy, KeyRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WAIcon } from "@/components/ui/wa-icon";
import { useIdentity } from "@/components/identity-context";
import { generateWelcomeToken, WELCOME_TOKEN_TTL_DAYS, type Employee } from "@/lib/employees-store";
import { logAuthEvent } from "@/lib/auth-audit";
import { getAppBaseUrl } from "@/lib/app-base-url";
import { buildResetMessage } from "@/lib/welcome-message";
import { addDaysISO, parseLocalDate, toWhatsAppNumber } from "@/lib/format";

/**
 * Admin-only: issues a single-use password reset link for an employee and hands it to the
 * admin to send over WhatsApp. Generating a new link invalidates any earlier one.
 * The employee sets their own password on /welcome/[token]; the admin never sees it.
 */
export function ResetLinkDialog({ employee, onClose }: { employee: Employee; onClose: () => void }) {
  const identity = useIdentity();
  const titleId = useId();
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const phone = toWhatsAppNumber(employee.phone);
  const expiresOn = parseLocalDate(addDaysISO(WELCOME_TOKEN_TTL_DAYS)).toLocaleDateString("en", {
    weekday: "long", day: "numeric", month: "long",
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function generate() {
    const token = generateWelcomeToken(employee.id);
    if (!token) return;
    setLink(`${getAppBaseUrl()}/welcome/${token}`);
    setCopied(false);
    logAuthEvent({
      employeeId: employee.id, employeeName: employee.name,
      actorId: identity.employeeId, actorName: identity.employeeName,
      action: "reset_link_issued",
    });
  }

  function sendWhatsApp() {
    if (!link || !phone) return;
    const msg = buildResetMessage({ firstName: employee.name, resetLink: link, expiresOn });
    window.open(`https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  }

  function copy() {
    if (!link) return;
    navigator.clipboard.writeText(link).then(() => setCopied(true)).catch(() => {});
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 id={titleId} className="text-base font-bold text-slate-900 dark:text-white">Password reset link</h3>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{employee.name}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
        </div>

        {!link ? (
          <div className="space-y-4">
            <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
              The link lets {employee.name.split(" ")[0]} set a new password. It works once, expires after{" "}
              {WELCOME_TOKEN_TTL_DAYS} days, and replaces any earlier link. They will be asked to verify their
              email or phone first.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button onClick={generate}><KeyRound className="h-4 w-4" /> Generate reset link</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#DCE9E6] bg-[#F5F8F7] p-3 dark:border-slate-700 dark:bg-slate-800">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Reset link · expires {expiresOn}</p>
              <p className="break-all text-xs text-slate-700 dark:text-slate-200">{link}</p>
            </div>
            <div className="grid gap-2">
              {phone ? (
                <button onClick={sendWhatsApp}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] py-2.5 text-sm font-bold text-white transition hover:bg-[#1ebe5d]">
                  <WAIcon className="h-4 w-4" /> Send on WhatsApp
                </button>
              ) : (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  No phone number on file. Add one in the employee&apos;s HR profile, or copy the link and send it another way.
                </p>
              )}
              <Button variant="outline" onClick={copy}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy link"}
              </Button>
            </div>
            <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
              Prototype: accounts are stored in this browser, so the link only works on this device until the backend phase.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
