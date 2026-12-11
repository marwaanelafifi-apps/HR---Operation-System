"use client";

import { useState } from "react";
import { Check, Copy, Link2, MoreHorizontal, Pencil, Plus, Power, PowerOff, Trash2 } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDateGB } from "@/lib/format";
import { linkState, sortLinksNewestFirst, submissionsFor, type LinkState } from "@/lib/recruitment";
import { cn } from "@/lib/utils";
import { deactivateLink, deleteLink, reactivateLink, type ApplicationLink, type JobApplication } from "@/lib/job-applications-store";
import { LinkFormDialog } from "./link-form-dialog";
import { useCopy } from "./shared";

const STATE_PILL: Record<LinkState, { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  active: { label: "Active", tone: "success" },
  expiring: { label: "Expires soon", tone: "warning" },
  expired: { label: "Expired", tone: "danger" },
  inactive: { label: "Deactivated", tone: "neutral" },
};

const linkUrl = (token: string) => `${window.location.origin}/apply/${token}`;

export function LinksTab({ links, apps, loaded }: { links: ApplicationLink[]; apps: JobApplication[]; loaded: boolean }) {
  const { employeeId, employeeName } = useIdentity();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ApplicationLink | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "delete" | "deactivate"; link: ApplicationLink } | null>(null);
  const [copied, copy] = useCopy();
  const sorted = sortLinksNewestFirst(links);
  const now = new Date();

  const newLink = () => { setEditing(null); setFormOpen(true); };
  const edit = (l: ApplicationLink) => { setEditing(l); setFormOpen(true); };

  const rows = sorted.map(link => {
    const state = linkState(link, now);
    const count = submissionsFor(link, apps);
    return { link, state, count, quota: link.maxSubmissions ? `${count} / ${link.maxSubmissions}` : `${count}` };
  });

  const actions = (link: ApplicationLink) => (
    <div className="flex items-center justify-end gap-1">
      <Button variant="ghost" size="sm" onClick={() => copy(link.token, linkUrl(link.token))} aria-label={`Copy link for ${link.jobTitle}`}>
        {copied === link.token ? <Check aria-hidden className="h-4 w-4 text-success-700" /> : <Copy aria-hidden className="h-4 w-4" />}
        {copied === link.token ? "Copied" : "Copy"}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="w-8 px-0" aria-label={`More actions for ${link.jobTitle}`}><MoreHorizontal aria-hidden className="h-4 w-4" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem className="gap-2" onSelect={() => edit(link)}><Pencil aria-hidden className="h-4 w-4" /> Edit</DropdownMenuItem>
          {link.active
            ? <DropdownMenuItem className="gap-2" onSelect={() => setConfirm({ kind: "deactivate", link })}><PowerOff aria-hidden className="h-4 w-4" /> Deactivate</DropdownMenuItem>
            : <DropdownMenuItem className="gap-2" onSelect={() => reactivateLink(link.token)}><Power aria-hidden className="h-4 w-4" /> Reactivate</DropdownMenuItem>}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setConfirm({ kind: "delete", link })} className="gap-2 text-danger-700 focus:text-danger-700 dark:text-rose-300"><Trash2 aria-hidden className="h-4 w-4" /> Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-secondary">Share a link with candidates; every application it collects lands in Applications.</p>
        <Button onClick={newLink}><Plus aria-hidden className="h-4 w-4" /> New link</Button>
      </div>

      {!loaded ? (
        <Skeleton className="h-48 w-full" />
      ) : links.length === 0 ? (
        <EmptyState
          className="rounded-lg border border-border bg-surface-card"
          icon={<Link2 className="h-8 w-8" aria-hidden />}
          title="No application links yet"
          description="Create a link to start collecting applications."
          action={<Button onClick={newLink}><Plus aria-hidden className="h-4 w-4" /> New link</Button>}
        />
      ) : (
        <>
          <PrototypeLinkNote />
          <div className="hidden overflow-hidden rounded-lg border border-border bg-surface-card shadow-sm lg:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Job title</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead>Submissions</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ link, state, quota }) => (
                  <TableRow key={link.token} className={cn(state !== "active" && state !== "expiring" && "bg-slate-50 dark:bg-slate-900")}>
                    <TableCell>
                      <p className="font-semibold text-primary">{link.jobTitle}</p>
                      <p className="max-w-[22rem] truncate font-mono text-xs text-muted" title={linkUrl(link.token)}>/apply/{link.token}</p>
                    </TableCell>
                    <TableCell><StatusPill status={STATE_PILL[state].label} tone={STATE_PILL[state].tone} /></TableCell>
                    <TableCell className="tabular-nums text-secondary">{quota}</TableCell>
                    <TableCell className="whitespace-nowrap text-secondary">{link.expiresAt ? fmtDateGB(link.expiresAt) : "Never"}</TableCell>
                    <TableCell className="whitespace-nowrap text-secondary">{fmtDateGB(link.createdAt)} · {link.createdByName}</TableCell>
                    <TableCell>{actions(link)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="space-y-2 lg:hidden">
            {rows.map(({ link, state, quota }) => (
              <li key={link.token} className={cn("rounded-lg border border-border p-3 shadow-sm", state === "active" || state === "expiring" ? "bg-surface-card" : "bg-slate-50 dark:bg-slate-900")}>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 flex-1 truncate font-semibold text-primary">{link.jobTitle}</p>
                  <StatusPill status={STATE_PILL[state].label} tone={STATE_PILL[state].tone} />
                </div>
                <p className="mt-0.5 truncate font-mono text-xs text-muted">/apply/{link.token}</p>
                <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
                  <div><dt className="text-xs text-muted">Submissions</dt><dd className="tabular-nums text-primary">{quota}</dd></div>
                  <div><dt className="text-xs text-muted">Expires</dt><dd className="text-primary">{link.expiresAt ? fmtDateGB(link.expiresAt) : "Never"}</dd></div>
                </dl>
                <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
                  <span className="text-xs text-muted">By {link.createdByName}</span>
                  {actions(link)}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <LinkFormDialog open={formOpen} link={editing} onOpenChange={setFormOpen} employeeId={employeeId} employeeName={employeeName} />
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={o => { if (!o) setConfirm(null); }}
        title={confirm?.kind === "delete" ? "Delete this link?" : "Deactivate this link?"}
        description={confirm?.kind === "delete"
          ? `"${confirm.link.jobTitle}" stops working and is removed. Applications already received are kept.`
          : `Candidates can no longer apply through "${confirm?.link.jobTitle ?? ""}". You can reactivate it later.`}
        confirmLabel={confirm?.kind === "delete" ? "Delete link" : "Deactivate"}
        variant={confirm?.kind === "delete" ? "danger" : "default"}
        onConfirm={() => {
          if (!confirm) return;
          if (confirm.kind === "delete") deleteLink(confirm.link.token); else deactivateLink(confirm.link.token);
        }}
      />
    </div>
  );
}
