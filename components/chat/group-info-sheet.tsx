"use client";

import { LogOut, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { Conversation } from "@/lib/chat-store";
import { fmtDateGB } from "@/lib/format";
import { MiniAvatar } from "./shared";

/**
 * Group name, members (the creator marked as admin), and what the viewer may do (Phase 7 A2):
 * the creator or a CEO / Owner edits and deletes; any other member can leave.
 */
export function GroupInfoSheet({ conv, myId, open, onOpenChange, canManage, canLeave, onEdit, onDelete, onLeave }: {
  conv: Conversation | null;
  myId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  canManage: boolean;
  canLeave: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onLeave: () => void;
}) {
  const members = conv ? [...conv.members].sort((a, b) => (a.id === myId ? -1 : b.id === myId ? 1 : a.name.localeCompare(b.name))) : [];
  return (
    <Sheet open={open && !!conv} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-sm">
        {conv && (
          <>
            <SheetHeader>
              <SheetTitle dir="auto" className="text-left"><bdi>{conv.name}</bdi></SheetTitle>
              <SheetDescription>Group · {conv.members.length} members · created {fmtDateGB(conv.createdAt)}</SheetDescription>
            </SheetHeader>
            <section aria-labelledby="group-members" className="min-h-0 flex-1 overflow-y-auto">
              <h3 id="group-members" className="mb-2 text-sm font-semibold text-primary">Members</h3>
              <ul className="divide-y divide-border rounded-md border border-border">
                {members.map(m => (
                  <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                    <MiniAvatar name={m.name} size="xs" />
                    <span className="min-w-0 flex-1 truncate text-sm text-primary"><bdi><bdi>{m.name}</bdi></bdi>{m.id === myId && <span className="text-secondary"> (you)</span>}</span>
                    {m.id === conv.createdById && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-900 dark:text-brand-200">Admin</span>}
                  </li>
                ))}
              </ul>
            </section>
            <SheetFooter className="flex-col gap-2 sm:flex-col">
              {!canManage && (
                <p className="text-xs text-secondary">Only {conv.createdById === myId ? "you" : conv.createdByName} (who made the group) or a CEO / Owner can change or delete it.</p>
              )}
              {canManage && <Button variant="outline" onClick={onEdit}><Pencil aria-hidden className="h-4 w-4" /> Edit name and members</Button>}
              {canLeave && <Button variant="outline" onClick={onLeave}><LogOut aria-hidden className="h-4 w-4" /> Leave group</Button>}
              {canManage && <Button variant="destructive" onClick={onDelete}><Trash2 aria-hidden className="h-4 w-4" /> Delete group</Button>}
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
