"use client";

import { KeyRound, MoreHorizontal, Pencil, Trash2, UserCheck, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Employee } from "@/lib/employees-store";

export type UserAction = "edit" | "reset" | "toggle-status" | "delete";

/** Edit button plus a labelled menu for the rarer actions. */
export function UserRowActions({ emp, onAction }: { emp: Employee; onAction: (a: UserAction, emp: Employee) => void }) {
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
          <DropdownMenuItem onSelect={() => onAction("reset", emp)}>
            <KeyRound className="mr-2 h-4 w-4" aria-hidden /> Send password reset link
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onAction("toggle-status", emp)}>
            {inactive ? <UserCheck className="mr-2 h-4 w-4" aria-hidden /> : <UserX className="mr-2 h-4 w-4" aria-hidden />}
            {inactive ? "Activate" : "Deactivate"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => onAction("delete", emp)} className="text-danger-700 focus:text-danger-700 dark:text-rose-300">
            <Trash2 className="mr-2 h-4 w-4" aria-hidden /> Delete employee
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
