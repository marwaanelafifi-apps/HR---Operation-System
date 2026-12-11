"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { getUnreadCount, onChatChanged } from "@/lib/chat-store";

export const CHAT_LAUNCHER_ATTR = "data-chat-launcher";

/**
 * Chats button in the top bar, next to the bell. It used to float over the bottom-right
 * corner of every page, where it covered table rows and bottom actions; the top bar has room
 * for it at every width. Hidden on /chat, which is the full page.
 */
export function ChatLauncher({ open, onToggle, className }: { open: boolean; onToggle: () => void; className: string }) {
  const pathname = usePathname();
  const identity = useIdentity();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    const refresh = () => setUnread(getUnreadCount(identity.employeeId));
    refresh();
    return onChatChanged(refresh);
  }, [identity.employeeId]);

  if (pathname === "/chat") return null;

  return (
    <button
      type="button"
      {...{ [CHAT_LAUNCHER_ATTR]: "" }}
      onClick={onToggle}
      aria-expanded={open}
      aria-haspopup="dialog"
      aria-label={unread > 0 ? `Chats, ${unread} unread` : "Chats"}
      className={`${className} relative ${open ? "bg-brand-50 text-brand-700 dark:bg-white/[0.07] dark:text-white" : ""}`}
    >
      <MessageSquare aria-hidden className="h-[18px] w-[18px]" />
      {unread > 0 && (
        <span aria-hidden className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-700 px-1 text-[10px] font-semibold leading-none text-white tabular-nums ring-2 ring-surface-card dark:bg-brand-300 dark:text-brand-950">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </button>
  );
}
