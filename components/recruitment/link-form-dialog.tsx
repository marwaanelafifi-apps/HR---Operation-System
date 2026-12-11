"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { localDateISO, todayISO } from "@/lib/format";
import { expiryFromDate, maxSubmissionsFrom } from "@/lib/recruitment";
import { createLink, updateLink, type ApplicationLink } from "@/lib/job-applications-store";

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

  useEffect(() => {
    if (!open) return;
    setTitle(link?.jobTitle ?? "");
    setExpiry(link?.expiresAt ? localDateISO(new Date(link.expiresAt)) : "");
    setMax(link?.maxSubmissions?.toString() ?? "");
    setTried(false);
  }, [open, link]);

  function save() {
    setTried(true);
    if (!title.trim()) return;
    const expiresAt = expiryFromDate(expiry);
    const maxSubmissions = maxSubmissionsFrom(max);
    if (link) updateLink(link.token, { jobTitle: title.trim(), expiresAt, maxSubmissions });
    else createLink(title.trim(), employeeId, employeeName, expiresAt, maxSubmissions);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{link ? "Edit application link" : "New application link"}</DialogTitle>
          <DialogDescription>Candidates open this link to fill in the online application form.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); save(); }}>
          <FormField label="Job title" htmlFor="link-title" required error={tried && !title.trim() ? "Enter the job title candidates apply for." : undefined}>
            <Input id="link-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Sales Broker" autoFocus />
          </FormField>
          <FormField label="Expires on" help="Leave empty for a link that never expires. It stops working at the end of that day.">
            <DatePicker value={expiry} onChange={setExpiry} min={todayISO()} ariaLabel="Expires on" placeholder="Never" />
          </FormField>
          <FormField label="Maximum submissions" htmlFor="link-max" help="Leave empty for unlimited.">
            <Input id="link-max" type="number" min={1} inputMode="numeric" value={max} onChange={e => setMax(e.target.value)} placeholder="Unlimited" />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">{link ? "Save changes" : "Create link"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
