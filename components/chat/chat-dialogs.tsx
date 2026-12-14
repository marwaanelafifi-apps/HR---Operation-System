"use client";

import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { loadEmployees, type Employee } from "@/lib/employees-store";
import type { ChatMember } from "@/lib/chat-store";
import { MiniAvatar } from "./shared";

/** Active colleagues other than me, filtered by name, role or department. */
function usePeople(query: string): Employee[] {
  const identity = useIdentity();
  return useMemo(() => {
    const q = query.trim().toLowerCase();
    return loadEmployees()
      .filter(e => e.id !== identity.employeeId && e.status === "Active")
      .filter(e => !q || `${e.name} ${e.role} ${e.department}`.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [identity.employeeId, query]);
}

function PeopleSearch({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative">
      <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <Input id={id} type="search" value={value} onChange={e => onChange(e.target.value)} placeholder="Name, role or department" className="pl-9" autoComplete="off" />
    </div>
  );
}

/** Pick one colleague; an existing chat with them opens instead of a second one. */
export function NewChatDialog({ open, onOpenChange, onSelect }: {
  open: boolean; onOpenChange: (o: boolean) => void; onSelect: (member: ChatMember) => void;
}) {
  const [query, setQuery] = useState("");
  const people = usePeople(query);
  useEffect(() => { if (!open) setQuery(""); }, [open]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>New chat</DialogTitle>
          <DialogDescription>Choose a colleague. If you already have a chat with them, it opens.</DialogDescription>
        </DialogHeader>
        <label htmlFor="new-chat-search" className="sr-only">Search colleagues</label>
        <PeopleSearch id="new-chat-search" value={query} onChange={setQuery} />
        <ul className="-mx-2 max-h-80 overflow-y-auto" aria-label="Colleagues">
          {people.map(e => (
            <li key={e.id}>
              <button type="button" onClick={() => onSelect({ id: e.id, name: e.name })}
                className="flex min-h-12 w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-brand-25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:hover:bg-slate-800">
                <MiniAvatar name={e.name} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-primary"><bdi>{e.name}</bdi></span>
                  <span className="block truncate text-xs text-secondary">{e.role} · {e.department}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {people.length === 0 && <p className="py-6 text-center text-sm text-secondary">No colleague matches &ldquo;{query}&rdquo;.</p>}
      </DialogContent>
    </Dialog>
  );
}

/** Create a group, or edit its name and members. I am always a member and am not listed. */
export function GroupDialog({ open, onOpenChange, initial, onConfirm }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: { name: string; members: ChatMember[] };
  onConfirm: (name: string, members: ChatMember[]) => void;
}) {
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<ChatMember[]>([]);
  const [query, setQuery] = useState("");
  const [tried, setTried] = useState(false);
  const people = usePeople(query);

  useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? "");
    setSelected(initial?.members ?? []);
    setQuery("");
    setTried(false);
  }, [open, initial]);

  const toggle = (e: Employee) =>
    setSelected(s => s.some(m => m.id === e.id) ? s.filter(m => m.id !== e.id) : [...s, { id: e.id, name: e.name }]);
  const nameError = tried && !name.trim() ? "Give the group a name." : undefined;
  const membersError = tried && selected.length === 0 ? "Choose at least one member." : undefined;

  function submit() {
    setTried(true);
    if (!name.trim() || selected.length === 0) return;
    onConfirm(name.trim(), selected);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{initial ? "Edit group" : "New group"}</DialogTitle>
          <DialogDescription>{initial ? "Rename the group or change who is in it. You stay a member." : "You are added as a member and the group admin."}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); submit(); }}>
          <FormField label="Group name" htmlFor="group-name" error={nameError} required>
            <Input id="group-name" value={name} onChange={e => setName(e.target.value)} placeholder="For example: Sales team" maxLength={60} />
          </FormField>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-primary">Members <span className="font-normal text-secondary">· {selected.length} chosen</span></legend>
            <label htmlFor="group-search" className="sr-only">Search colleagues</label>
            <PeopleSearch id="group-search" value={query} onChange={setQuery} />
            <ul className="max-h-60 overflow-y-auto rounded-md border border-border" aria-label="Colleagues">
              {people.map(e => {
                const id = `member-${e.id}`;
                return (
                  <li key={e.id} className="flex min-h-12 items-center gap-3 border-b border-border px-3 py-2 last:border-b-0">
                    <Checkbox id={id} checked={selected.some(m => m.id === e.id)} onCheckedChange={() => toggle(e)} />
                    <label htmlFor={id} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                      <MiniAvatar name={e.name} size="xs" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-primary"><bdi>{e.name}</bdi></span>
                        <span className="block truncate text-xs text-secondary">{e.role}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
              {people.length === 0 && <li className="px-3 py-6 text-center text-sm text-secondary">No colleague matches &ldquo;{query}&rdquo;.</li>}
            </ul>
            {membersError && <p role="alert" className="text-sm text-danger-700 dark:text-rose-300">{membersError}</p>}
          </fieldset>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">{initial ? "Save changes" : "Create group"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
