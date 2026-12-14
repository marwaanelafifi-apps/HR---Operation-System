"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToolbarSearch } from "@/components/ui/toolbar";
import { postAnnouncement, type AudienceKind, type Priority } from "@/lib/announcements-store";
import { composeErrors, type ComposeForm } from "@/lib/announcements-view";
import type { Department } from "@/lib/departments-store";
import type { Employee } from "@/lib/employees-store";
import { cn } from "@/lib/utils";

const EMPTY: ComposeForm = { title: "", body: "", audience: "all", departmentId: "", targetIds: [] };

function Choice({ name, value, checked, onChange, label, help }: { name: string; value: string; checked: boolean; onChange: () => void; label: string; help?: string }) {
  return (
    <label className={cn(
      "flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-sm transition-colors duration-fast",
      "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600",
      checked ? "border-brand-700 bg-brand-50 dark:border-brand-300 dark:bg-brand-950" : "border-border hover:border-brand-600",
    )}>
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="mt-0.5 h-4 w-4 accent-brand-700" />
      <span>
        <span className="block font-medium text-primary">{label}</span>
        {help && <span className="block text-xs text-muted">{help}</span>}
      </span>
    </label>
  );
}

/** Compose an announcement: everyone, one department, or chosen people. */
export function ComposeDialog({ open, onOpenChange, depts, people, postedBy, postedById }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  depts: Department[];
  people: Employee[];
  postedBy: string;
  postedById: string;
}) {
  const [form, setForm] = useState<ComposeForm>(EMPTY);
  const [priority, setPriority] = useState<Priority>("normal");
  const [pinned, setPinned] = useState(false);
  const [tried, setTried] = useState(false);
  const [q, setQ] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);

  useEffect(() => { if (open) { setForm({ ...EMPTY, departmentId: depts[0]?.id ?? "" }); setPriority("normal"); setPinned(false); setTried(false); setQ(""); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- reset on open only

  const errors = tried ? composeErrors(form) : {};
  const set = (patch: Partial<ComposeForm>) => setForm(f => ({ ...f, ...patch }));
  const active = useMemo(() => people.filter(p => p.status === "Active"), [people]);
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    return active.filter(p => !s || `${p.name} ${p.role} ${p.department}`.toLowerCase().includes(s));
  }, [active, q]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (Object.keys(composeErrors(form)).length) return;
    postAnnouncement({
      title: form.title.trim(), body: form.body.trim(), priority, pinned, postedBy, postedById, audience: form.audience,
      departmentId: form.audience === "department" ? form.departmentId : undefined,
      targetIds: form.audience === "specific" ? form.targetIds : [],
    });
    onOpenChange(false);
  }

  // Closing with something typed asks first (like Edit profile).
  const dirty = !!form.title.trim() || !!form.body.trim() || form.targetIds.length > 0;
  const requestClose = (o: boolean) => { if (o) onOpenChange(true); else if (dirty) setConfirmClose(true); else onOpenChange(false); };

  const toggle = (id: string) => set({ targetIds: form.targetIds.includes(id) ? form.targetIds.filter(x => x !== id) : [...form.targetIds, id] });
  const audiences: { key: AudienceKind; label: string; help: string }[] = [
    { key: "all", label: "Everyone", help: `${active.length} active people` },
    { key: "department", label: "A department", help: "Everyone in one team" },
    { key: "specific", label: "Chosen people", help: "Pick names" },
  ];

  return (
    <>
    <Dialog open={open} onOpenChange={requestClose}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>New announcement</DialogTitle>
          <DialogDescription>It appears on Home and in Announcements for the people you choose. Saved in this browser only.</DialogDescription>
        </DialogHeader>
        <form id="compose-announcement" onSubmit={submit} noValidate className="space-y-4">
          <FormField label="Title" htmlFor="an-title" required error={errors.title}>
            <Input id="an-title" value={form.title} onChange={e => set({ title: e.target.value })} placeholder="e.g. Office closed on Thursday" dir="auto" />
          </FormField>
          <FormField label="Message" htmlFor="an-body" required error={errors.body}>
            <Textarea id="an-body" rows={5} value={form.body} onChange={e => set({ body: e.target.value })} dir="auto" />
          </FormField>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-primary">Send to</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {audiences.map(a => (
                <Choice key={a.key} name="audience" value={a.key} checked={form.audience === a.key} onChange={() => set({ audience: a.key })} label={a.label} help={a.help} />
              ))}
            </div>
            {form.audience === "department" && (
              <Select value={form.departmentId} onValueChange={v => set({ departmentId: v })}>
                <SelectTrigger aria-label="Department"><SelectValue placeholder="Choose a department" /></SelectTrigger>
                <SelectContent>
                  {depts.map(d => <SelectItem key={d.id} value={d.id}>{d.name} · {d.memberIds.length} {d.memberIds.length === 1 ? "person" : "people"}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            {form.audience === "specific" && (
              <div className="space-y-2 rounded-md border border-border p-3">
                <ToolbarSearch value={q} onChange={setQ} placeholder="Search people" className="w-full" />
                <ul className="max-h-56 space-y-1 overflow-y-auto" aria-label="People">
                  {matches.map(p => (
                    <li key={p.id}>
                      <label className="flex cursor-pointer items-center gap-2.5 rounded px-1.5 py-1.5 text-sm hover:bg-brand-25 dark:hover:bg-slate-800">
                        <Checkbox checked={form.targetIds.includes(p.id)} onCheckedChange={() => toggle(p.id)} aria-label={p.name} />
                        <span className="font-medium text-primary"><bdi>{p.name}</bdi></span>
                        <span className="truncate text-xs text-muted">{p.role}{p.department ? ` · ${p.department}` : ""}</span>
                      </label>
                    </li>
                  ))}
                  {matches.length === 0 && <li className="px-1.5 py-2 text-sm text-muted">Nobody matches “{q}”.</li>}
                </ul>
                <p className="text-xs text-secondary" aria-live="polite">{form.targetIds.length} selected</p>
              </div>
            )}
            {errors.audience && <p className="text-xs text-danger-700 dark:text-rose-300">{errors.audience}</p>}
          </fieldset>

          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="sr-only">Options</legend>
            <label className="flex items-center justify-between gap-3 rounded-md border border-border p-3 text-sm">
              <span><span className="block font-medium text-primary">Urgent</span><span className="block text-xs text-muted">Marked with a red Urgent label</span></span>
              <Switch checked={priority === "urgent"} onCheckedChange={c => setPriority(c ? "urgent" : "normal")} aria-label="Mark as urgent" />
            </label>
            <label className="flex items-center justify-between gap-3 rounded-md border border-border p-3 text-sm">
              <span><span className="block font-medium text-primary">Pin to the top</span><span className="block text-xs text-muted">Stays above newer posts</span></span>
              <Switch checked={pinned} onCheckedChange={setPinned} aria-label="Pin to the top" />
            </label>
          </fieldset>
        </form>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => requestClose(false)}>Cancel</Button>
          <Button type="submit" form="compose-announcement">Post announcement</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <ConfirmDialog open={confirmClose} onOpenChange={setConfirmClose} title="Discard this announcement?"
      description="What you wrote is not posted or saved." confirmLabel="Discard" cancelLabel="Keep writing"
      onConfirm={() => { setConfirmClose(false); onOpenChange(false); }} />
    </>
  );
}
