"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { localDateISO, todayISO } from "@/lib/format";
import { expiryFromDate, maxSubmissionsFrom } from "@/lib/recruitment";
import { createLink, updateLink, type ApplicationLink } from "@/lib/job-applications-store";
import { useCopy } from "./shared";

/** Create a new application link (`link` = null) or edit one. Same fields and rules as before. */
export function LinkFormDialog({ open, link, onOpenChange, employeeId, employeeName }: {
  open: boolean;
  link: ApplicationLink | null;
  onOpenChange: (open: boolean) => void;
  employeeId: string;
  employeeName: string;
}) {
  const [title, setTitle] = useState("");
  const [expiry, setExpiry] = useState("");
  const [max, setMax] = useState("");
  const [tried, setTried] = useState(false);
  const [created, setCreated] = useState<ApplicationLink | null>(null);
  const [copied, copy] = useCopy();
  const maxInvalid = max.trim() !== "" && !(Number(max) >= 1 && Number.isInteger(Number(max)));

  useEffect(() => {
    if (!open) return;
    setTitle(link?.jobTitle ?? "");
    setExpiry(link?.expiresAt ? localDateISO(new Date(link.expiresAt)) : "");
    setMax(link?.maxSubmissions?.toString() ?? "");
    setTried(false);
    setCreated(null);
  }, [open, link]);

  function save() {
    setTried(true);
    if (!title.trim() || maxInvalid) return;
    const expiresAt = expiryFromDate(expiry);
    const maxSubmissions = maxSubmissionsFrom(max);
    if (link) { updateLink(link.token, { jobTitle: title.trim(), expiresAt, maxSubmissions }); onOpenChange(false); return; }
    // A new link is made to be shared: show it straight away with Copy.
    setCreated(createLink(title.trim(), employeeId, employeeName, expiresAt, maxSubmissions));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle>Link created</DialogTitle>
              <DialogDescription>{created.jobTitle}. Share it with candidates; they fill in the online form.</DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-2 rounded-md bg-brand-25 p-2 dark:bg-slate-900">
              <p className="min-w-0 flex-1 truncate font-mono text-sm text-primary" title={`${window.location.origin}/apply/${created.token}`}>{window.location.origin}/apply/{created.token}</p>
              <Button size="sm" variant="outline" onClick={() => copy("new", `${window.location.origin}/apply/${created.token}`)}>
                {copied === "new" ? <><Check aria-hidden className="h-4 w-4" /> Copied</> : <><Copy aria-hidden className="h-4 w-4" /> Copy</>}
              </Button>
            </div>
            <PrototypeLinkNote />
            <DialogFooter><Button onClick={() => onOpenChange(false)}>Done</Button></DialogFooter>
          </>
        ) : (
        <>
        <DialogHeader>
          <DialogTitle>{link ? "Edit application link" : "New application link"}</DialogTitle>
          <DialogDescription>Candidates open this link to fill in the online application form.</DialogDescription>
        </DialogHeader>
        <form noValidate className="space-y-4" onSubmit={e => { e.preventDefault(); save(); }}>
          <FormField label="Job title" htmlFor="link-title" required error={tried && !title.trim() ? "Enter the job title candidates apply for." : undefined}>
            <Input id="link-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Sales Broker" autoFocus />
          </FormField>
          <FormField label="Expires on" help="Leave empty for a link that never expires. It stops working at the end of that day.">
            <DatePicker value={expiry} onChange={setExpiry} min={todayISO()} ariaLabel="Expires on" placeholder="Never" />
          </FormField>
          <FormField label="Maximum submissions" htmlFor="link-max" help="Leave empty for unlimited." error={tried && maxInvalid ? "Enter a whole number of 1 or more, or leave it empty." : undefined}>
            <Input id="link-max" type="number" min={1} inputMode="numeric" value={max} onChange={e => setMax(e.target.value)} placeholder="Unlimited" />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">{link ? "Save changes" : "Create link"}</Button>
          </DialogFooter>
        </form>
        </>
        )}
      </DialogContent>
    </Dialog>
  );
}
