"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bell, KeyRound, Mail, MailPlus, MoreHorizontal, Pencil, Phone, RefreshCw, UserCog } from "lucide-react";
import { WAIcon } from "@/components/ui/wa-icon";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { ContactChip } from "@/components/recruitment/detail-header";
import { Lightbox, type PreviewItem } from "@/components/recruitment/ui";
import { EmployeeAvatar, EmployeeStatusPill, ProbationBadge, RolePill } from "@/components/hr/employees/employees-list";
import { getAppBaseUrl } from "@/lib/app-base-url";
import { buildWelcomeMessage } from "@/lib/welcome-message";
import { toWhatsAppNumber } from "@/lib/format";
import { hasLoginCredential, isWelcomeTokenExpired, resendWelcomeToken, type Employee } from "@/lib/employees-store";
import { hrTabHref } from "@/lib/hr-tabs";

/** Opens WhatsApp with the welcome link only (never a password). False when there is no usable phone. */
function sendWelcomeWhatsApp(emp: Employee): boolean {
  if (!emp.welcomeToken) return true;
  const phone = toWhatsAppNumber(emp.phone);
  if (!phone) return false;
  const msg = buildWelcomeMessage({ firstName: emp.name, jobTitle: emp.title || emp.role, welcomeLink: `${getAppBaseUrl()}/welcome/${emp.welcomeToken}`, lang: "en" });
  // api.whatsapp.com/send handles 4-byte UTF-8 (emoji) more reliably than wa.me on WhatsApp Desktop.
  window.open(`https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  return true;
}

/**
 * Who this is, how to reach them and what HR can do. Actions (HR view only): Edit, Create login
 * account, Send welcome link; the rest sit in "More actions". Reissuing a welcome link asks first,
 * because it invalidates the link already sent.
 */
export function ProfileHeader({ emp, hrView, isSelf, canManageLogins, showCode, backToEmployees, pendingDocs, onEdit, onRequestAll, refresh }: {
  emp: Employee;
  hrView: boolean;
  isSelf: boolean;
  /** Employee code is people data (lib/profile-access); a Sales Manager's team view leaves it out. */
  showCode: boolean;
  /** "← Employees" only for viewers who can open HR. */
  backToEmployees: boolean;
  /** Full-access viewers may create sign-in accounts and reissue welcome links (unchanged rule). */
  canManageLogins: boolean;
  pendingDocs: number;
  onEdit: () => void;
  onRequestAll: () => void;
  refresh: () => void;
}) {
  const [photo, setPhoto] = useState<PreviewItem | null>(null);
  const [noPhone, setNoPhone] = useState(false);
  const [reissue, setReissue] = useState(false);
  const [requestAll, setRequestAll] = useState(false);
  const hasLogin = hasLoginCredential(emp);
  const liveLink = !!emp.welcomeToken && !emp.welcomeTokenUsedAt && !isWelcomeTokenExpired(emp);
  const wa = toWhatsAppNumber(emp.phone);
  const Heading = isSelf ? "h2" : "h1";

  return (
    <header className="rounded-lg border border-border bg-surface-card p-4 shadow-sm sm:p-5">
      {backToEmployees && (
        <Link href={hrTabHref("employees")} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-link hover:text-link-hover hover:underline">
          <ArrowLeft aria-hidden className="h-4 w-4" /> Employees
        </Link>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          {emp.photoData ? (
            <button type="button" onClick={() => setPhoto({ src: emp.photoData!, title: `${emp.name} — photo`, filename: `${emp.name.replace(/\s+/g, "_")}_photo` })}
              aria-label={`View ${emp.name}'s photo full size`} className="shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
              <EmployeeAvatar emp={emp} className="h-16 w-16 rounded-xl sm:h-20 sm:w-20" />
            </button>
          ) : <EmployeeAvatar emp={emp} className="h-16 w-16 rounded-xl text-xl sm:h-20 sm:w-20" />}
          <div className="min-w-0">
            <Heading className="text-xl font-semibold tracking-tight text-primary sm:text-2xl" dir="auto"><bdi>{emp.name}</bdi></Heading>
            <p className="mt-0.5 text-sm text-secondary">
              {[emp.title, emp.department, showCode ? emp.employeeCode : undefined].filter(Boolean).join(" · ") || "No job title yet"}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <RolePill role={emp.role} />
              <EmployeeStatusPill status={emp.status} />
              <ProbationBadge emp={emp} />
            </div>
          </div>
        </div>

        {hrView && (
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {!hasLogin && canManageLogins && (
              <Button asChild>
                <Link href={`/admin?tab=users&linkEmployee=${encodeURIComponent(emp.id)}`}><KeyRound aria-hidden className="h-4 w-4" /> Create login account</Link>
              </Button>
            )}
            {liveLink && (
              <Button variant="outline" onClick={() => setNoPhone(!sendWelcomeWhatsApp(emp))}>
                <WAIcon className="h-4 w-4" /> Send welcome link
              </Button>
            )}
            <Button variant="outline" onClick={onEdit}><Pencil aria-hidden className="h-4 w-4" /> Edit</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" className="h-10 w-10" aria-label="More actions"><MoreHorizontal aria-hidden className="h-4 w-4" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="text-xs text-muted">More actions</DropdownMenuLabel>
                <DropdownMenuItem className="gap-2" disabled={pendingDocs === 0} onSelect={() => setRequestAll(true)}>
                  <Bell aria-hidden className="h-4 w-4" /> Request all documents not yet asked for{pendingDocs ? ` (${pendingDocs})` : ""}
                </DropdownMenuItem>
                {hasLogin && canManageLogins && (
                  // A new link invalidates the old one, so it is offered only when it can actually be sent.
                  <DropdownMenuItem className="gap-2" disabled={!wa} onSelect={() => setReissue(true)}>
                    <RefreshCw aria-hidden className="h-4 w-4" /> {wa ? "Send a new welcome link" : "New welcome link: add a phone first"}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild className="gap-2">
                  <Link href={`/admin?tab=users&linkEmployee=${encodeURIComponent(emp.id)}`}><UserCog aria-hidden className="h-4 w-4" /> Change role or status in Settings</Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {(emp.email || emp.phone) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {emp.email && (
            <ContactChip icon={Mail} value={emp.email} href={`mailto:${emp.email}`} kind="email"
              action={{ href: `mailto:${emp.email}`, label: `Write an email to ${emp.name}`, icon: <MailPlus aria-hidden className="h-4 w-4" /> }} />
          )}
          {emp.phone && wa && (
            <ContactChip icon={Phone} value={emp.phone} href={`tel:${emp.phone.replace(/[^\d+]/g, "")}`} kind="phone number"
              action={{ href: `https://wa.me/${wa}`, label: `Message ${emp.name} on WhatsApp`, icon: <WAIcon className="h-4 w-4" />, external: true }} />
          )}
        </div>
      )}
      {hrView && !emp.phone && <p className="mt-3 text-sm text-secondary">No phone number yet: add one with Edit to send WhatsApp links.</p>}
      {noPhone && <p role="alert" className="mt-2 text-sm font-medium text-warning-700 dark:text-amber-300">This employee has no usable phone number. Add one with Edit first.</p>}
      {hrView && wa && (liveLink || (hasLogin && canManageLogins)) && <div className="mt-2"><PrototypeLinkNote /></div>}

      <Lightbox preview={photo} onClose={() => setPhoto(null)} />
      <ConfirmDialog open={reissue} onOpenChange={setReissue} variant="default"
        title="Send a new welcome link?"
        description={`The link sent before stops working. ${emp.name}'s password does not change. WhatsApp opens with the new link.`}
        confirmLabel="Create and send link"
        onConfirm={() => {
          if (!wa) { setNoPhone(true); return; } // never invalidate the working link when nothing can be sent
          const token = resendWelcomeToken(emp.id);
          if (token) setNoPhone(!sendWelcomeWhatsApp({ ...emp, welcomeToken: token, welcomeTokenUsedAt: undefined }));
          setReissue(false);
          refresh();
        }} />
      <ConfirmDialog open={requestAll} onOpenChange={setRequestAll} variant="default"
        title={`Request ${pendingDocs} document${pendingDocs === 1 ? "" : "s"} from ${emp.name}?`}
        description="Each one is marked as requested and shows on their profile for them to submit."
        confirmLabel="Request documents" onConfirm={() => { onRequestAll(); setRequestAll(false); }} />
    </header>
  );
}
