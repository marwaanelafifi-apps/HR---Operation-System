"use client";

import { KeyRound, MoreHorizontal, Pencil, Trash2, UserCheck, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { hasLoginCredential, type Employee } from "@/lib/employees-store";

export type UserAction = "edit" | "reset" | "toggle-status" | "delete";

/** Edit button plus a labelled menu for the rarer actions. */
export function UserRowActions({ emp, onAction, blocked, canManageSignIns }: {
  emp: Employee;
  onAction: (a: UserAction, emp: Employee) => void;
  /** `users_manage`: reset / welcome links (Phase 7 A3). */
  canManageSignIns: boolean;
  /** Why delete / deactivate is not allowed for this row (yourself, the last CEO / Owner), or null. */
  blocked: { delete: string | null; deactivate: string | null };
}) {
  const inactive = emp.status === "Inactive";
  return (
    <div className="flex items-center justify-end gap-1">
      <Button variant="ghost" size="sm" onClick={() => onAction("edit", emp)} aria-label={`Edit ${emp.name}`}>
        <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`More actions for ${emp.name}`}>
            <MoreHorizontal className="h-4 w-4" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {canManageSignIns && (
            <DropdownMenuItem onSelect={() => onAction("reset", emp)}>
              <KeyRound className="mr-2 h-4 w-4" aria-hidden /> {hasLoginCredential(emp) ? "Send password reset link" : "Send welcome link"}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => onAction("toggle-status", emp)} disabled={!inactive && !!blocked.deactivate} className="items-start">
            {inactive ? <UserCheck className="mr-2 mt-0.5 h-4 w-4" aria-hidden /> : <UserX className="mr-2 mt-0.5 h-4 w-4" aria-hidden />}
            <MenuLabel text={inactive ? "Activate" : "Deactivate"} reason={inactive ? null : blocked.deactivate} />
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => onAction("delete", emp)} disabled={!!blocked.delete} className="items-start text-danger-700 focus:text-danger-700 dark:text-rose-300">
            <Trash2 className="mr-2 mt-0.5 h-4 w-4" aria-hidden /> <MenuLabel text="Delete employee" reason={blocked.delete} />
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function MenuLabel({ text, reason }: { text: string; reason: string | null }) {
  return (
    <span className="min-w-0">
      <span className="block">{text}</span>
      {reason && <span className="block text-xs text-muted">{reason}</span>}
    </span>
  );
}
