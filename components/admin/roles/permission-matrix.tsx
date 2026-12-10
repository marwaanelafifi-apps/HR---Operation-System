"use client";

import { Fragment } from "react";
import { Lock, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { groupedPermissions, isBuiltInRole, type PermissionMatrix } from "@/lib/role-matrix";
import { cn } from "@/lib/utils";

const GROUPS = groupedPermissions();

type Props = {
  roles: string[];
  perms: PermissionMatrix;
  saved: PermissionMatrix;
  holders: Record<string, number>;
  onToggle: (role: string, key: string, on: boolean) => void;
  onRename: (role: string) => void;
  onDelete: (role: string) => void;
};

/** Roles × permissions grid for ≥768 px. The permission column stays put while roles scroll sideways. */
export function PermissionMatrixTable({ roles, perms, saved, holders, onToggle, onRename, onDelete }: Props) {
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">Permissions by role. Each row names the screen it controls.</caption>
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 z-10 min-w-[16rem] border-b border-border bg-surface-card px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted">
              Permission
            </th>
            {roles.map(role => (
              <th key={role} scope="col" className="min-w-[7.5rem] border-b border-border bg-surface-card px-2 py-3 text-center align-bottom">
                <RoleHeader role={role} holders={holders[role] ?? 0} onRename={onRename} onDelete={onDelete} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {GROUPS.map(g => (
            <Fragment key={g.label}>
              <tr>
                <th scope="colgroup" colSpan={roles.length + 1} className="sticky left-0 border-b border-border bg-surface-page px-4 py-2 text-left text-xs font-semibold text-secondary">
                  {g.label}
                </th>
              </tr>
              {g.defs.map(def => (
                <tr key={def.key} className="group">
                  <th scope="row" className="sticky left-0 z-10 border-b border-border bg-surface-card px-4 py-3 text-left font-normal group-hover:bg-brand-25 dark:group-hover:bg-slate-800">
                    <span className="block font-medium text-primary">{def.label}</span>
                    <span className="block text-xs text-muted">Applies to: {def.appliesTo}</span>
                  </th>
                  {roles.map(role => {
                    const on = !!perms[role]?.[def.key];
                    const changed = on !== !!saved[role]?.[def.key];
                    return (
                      <td key={role} className={cn("border-b border-border px-2 py-3 text-center group-hover:bg-brand-25 dark:group-hover:bg-slate-800", changed && "bg-warning-50 dark:bg-amber-950")}>
                        <Checkbox
                          checked={on}
                          onCheckedChange={v => onToggle(role, def.key, v === true)}
                          aria-label={`${role}: ${def.label}`}
                          className="h-5 w-5"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RoleHeader({ role, holders, onRename, onDelete }: { role: string; holders: number; onRename: (r: string) => void; onDelete: (r: string) => void }) {
  const builtIn = isBuiltInRole(role);
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="text-xs font-semibold text-primary">{role}</span>
      <span className="flex items-center gap-1 text-xs font-normal text-muted">
        {builtIn && <Lock className="h-3 w-3" aria-label="Built-in role" />}
        {holders} {holders === 1 ? "person" : "people"}
      </span>
      {!builtIn && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="mt-0.5 h-7 w-7" aria-label={`Actions for role ${role}`}>
              <MoreHorizontal className="h-4 w-4" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center">
            <DropdownMenuItem onSelect={() => onRename(role)}><Pencil className="mr-2 h-4 w-4" aria-hidden /> Rename</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onDelete(role)} className="text-danger-700 focus:text-danger-700 dark:text-rose-300"><Trash2 className="mr-2 h-4 w-4" aria-hidden /> Delete role</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

/** Below 768 px: one role at a time, its switches grouped by area. */
export function PermissionList({ role, perms, saved, onToggle }: { role: string; perms: PermissionMatrix; saved: PermissionMatrix; onToggle: Props["onToggle"] }) {
  return (
    <div className="space-y-5">
      {GROUPS.map(g => (
        <fieldset key={g.label}>
          <legend className="text-xs font-semibold text-secondary">{g.label}</legend>
          <ul className="mt-2 divide-y divide-border rounded-md border border-border">
            {g.defs.map(def => {
              const on = !!perms[role]?.[def.key];
              const changed = on !== !!saved[role]?.[def.key];
              const id = `perm-${def.key}`;
              return (
                <li key={def.key} className={cn("flex items-start gap-3 px-3 py-3", changed && "bg-warning-50 dark:bg-amber-950")}>
                  <label htmlFor={id} className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-primary">{def.label}</span>
                    <span className="block text-xs text-muted">Applies to: {def.appliesTo}</span>
                  </label>
                  <Checkbox id={id} checked={on} onCheckedChange={v => onToggle(role, def.key, v === true)} className="mt-0.5 h-5 w-5" />
                </li>
              );
            })}
          </ul>
        </fieldset>
      ))}
    </div>
  );
}
