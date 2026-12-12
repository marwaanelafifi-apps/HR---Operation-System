import { Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { avatarBg, nameInitials } from "@/lib/format";

const SIZE = { xs: "h-7 w-7 text-[11px]", sm: "h-9 w-9 text-xs", md: "h-10 w-10 text-sm" } as const;

/** A person's initials on their deterministic colour. Decorative: the name is always written next to it. */
export function MiniAvatar({ name, size = "sm", className }: { name: string; size?: keyof typeof SIZE; className?: string }) {
  return (
    <span aria-hidden className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold", SIZE[size], avatarBg(name), className)}>
      {nameInitials(name)}
    </span>
  );
}

/** Group conversations get a people icon instead of initials. */
export function GroupAvatar({ size = "sm" }: { size?: keyof typeof SIZE }) {
  return (
    <span aria-hidden className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-900 dark:text-brand-200", SIZE[size])}>
      <Users className="h-4 w-4" />
    </span>
  );
}
