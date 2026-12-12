"use client";

import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { Conversation } from "@/lib/chat-store";
import { fmtDateGB } from "@/lib/format";
import { MiniAvatar } from "./shared";

/** Group name, members (the creator marked as admin), and Edit / Delete. Who may edit is unchanged: any member. */
export function GroupInfoSheet({ conv, myId, open, onOpenChange, onEdit, onDelete }: {
  conv: Conversation | null;
  myId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const members = conv ? [...conv.members].sort((a, b) => (a.id === myId ? -1 : b.id === myId ? 1 : a.name.localeCompare(b.name))) : [];
  return (
    <Sheet open={open && !!conv} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-sm">
        {conv && (
          <>
            <SheetHeader>
              <SheetTitle>{conv.name}</SheetTitle>
              <SheetDescription>Group · {conv.members.length} members · created {fmtDateGB(conv.createdAt)}</SheetDescription>
            </SheetHeader>
            <section aria-labelledby="group-members" className="min-h-0 flex-1 overflow-y-auto">
              <h3 id="group-members" className="mb-2 text-sm font-semibold text-primary">Members</h3>
              <ul className="divide-y divide-border rounded-md border border-border">
                {members.map(m => (
                  <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                    <MiniAvatar name={m.name} size="xs" />
                    <span className="min-w-0 flex-1 truncate text-sm text-primary">{m.name}{m.id === myId && <span className="text-secondary"> (you)</span>}</span>
                    {m.id === conv.createdById && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-900 dark:text-brand-200">Admin</span>}
                  </li>
                ))}
              </ul>
            </section>
            <SheetFooter className="flex-col gap-2 sm:flex-col">
              <Button variant="outline" onClick={onEdit}><Pencil aria-hidden className="h-4 w-4" /> Edit name and members</Button>
              <Button variant="destructive" onClick={onDelete}><Trash2 aria-hidden className="h-4 w-4" /> Delete group</Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
