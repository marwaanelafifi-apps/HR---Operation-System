import { cn } from "@/lib/utils";
import { avatarBg, nameInitials } from "@/lib/format";

/** Initials on the deterministic, token-based avatar colour for this name (`avatarBg`). */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-label={name}
      className={cn("inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold", avatarBg(name), className)}
    >
      {nameInitials(name)}
    </span>
  );
}
