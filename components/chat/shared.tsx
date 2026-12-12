import { Hash } from "lucide-react";
import { avatarBg, nameInitials } from "@/lib/format";

// ── Helpers ───────────────────────────────────────────────────────────────────
export function fmtTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
  const diff = Math.floor((now.getTime() - d.getTime()) / 86400000);
  if (diff === 1) return "Yesterday";
  if (diff < 7) return d.toLocaleDateString("en", { weekday: "short" });
  return d.toLocaleDateString("en", { month: "short", day: "numeric" });
}

export function fmtFull(iso: string) {
  return new Date(iso).toLocaleString("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// ── Avatar ────────────────────────────────────────────────────────────────────
export function MiniAvatar({ name, size = "sm" }: { name: string; size?: "xs" | "sm" | "md" }) {
  const sz = size === "xs" ? "h-6 w-6 text-[9px]" : size === "sm" ? "h-8 w-8 text-xs" : "h-10 w-10 text-sm";
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold ${sz} ${avatarBg(name)}`}>
      {nameInitials(name)}
    </span>
  );
}

// ── Group icon ────────────────────────────────────────────────────────────────
export function GroupAvatar({ size = "sm" }: { size?: "sm" | "md" }) {
  const sz = size === "sm" ? "h-8 w-8" : "h-10 w-10";
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-brand-700/10 text-brand-700 dark:bg-brand-300/10 dark:text-brand-300 ${sz}`}>
      <Hash className="h-4 w-4" />
    </span>
  );
}
