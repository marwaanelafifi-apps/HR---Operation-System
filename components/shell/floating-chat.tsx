"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Maximize2, MessageSquare, UserPlus, X } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { ConversationList } from "@/components/chat/conversation-list";
import { NewChatDialog } from "@/components/chat/chat-dialogs";
import { MessageThread } from "@/components/chat/message-thread";
import { useChatData } from "@/components/chat/use-chat-data";
import { createDirectConversation, type ChatMember } from "@/lib/chat-store";
import { visibleConversations } from "@/lib/chat-view";
import { CHAT_LAUNCHER_ATTR } from "./chat-launcher";

/** Clicks and keys inside portaled Radix layers (the New chat dialog, a message menu, a confirm) belong to the panel. */
function inPortaledLayer(el: Element | null): boolean {
  return !!el?.closest?.("[data-radix-popper-content-wrapper], [role='dialog'], [role='alertdialog'], [role='menu']");
}

/**
 * The top-bar Chats panel (Phase 7 A6), built on the Chats page's own pieces: the same conversation
 * list, thread, composer, failed-send handling and message menu (`useChatData`). Opened by the top
 * bar's Chats button (./chat-launcher.tsx), positioned by ./floating-dock.tsx, hidden on /chat.
 * Esc steps back (thread → list → closed) and gives focus back to the Chats button; a click outside
 * closes it. "Open in Chats" opens the same conversation on the full page (?c=).
 */
export function FloatingChat({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const identity = useIdentity();
  const me: ChatMember = { id: identity.employeeId, name: identity.employeeName };
  const [activeId, setActiveId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [newChat, setNewChat] = useState(false);
  const { loaded, convs, messages, failed, send, dismissFailed, removeMessage } = useChatData(me, open ? activeId : null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Each opening starts on the conversation list.
  useEffect(() => { if (open) { setActiveId(null); setQuery(""); } }, [open]);

  const closeToLauncher = () => {
    onOpenChange(false);
    document.querySelector<HTMLElement>(`[${CHAT_LAUNCHER_ATTR}]`)?.focus();
  };

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      const t = e.target as Element;
      if (t.closest?.(`[${CHAT_LAUNCHER_ATTR}]`) || inPortaledLayer(t)) return; // the launcher toggles itself
      if (panelRef.current && !panelRef.current.contains(t)) onOpenChange(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape" || !panelRef.current?.contains(e.target as Node)) return; // Radix layers handle their own Esc
      e.preventDefault();
      if (activeId) setActiveId(null); else closeToLauncher();
    }
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey); };
  }, [open, activeId]); // eslint-disable-line react-hooks/exhaustive-deps -- closeToLauncher only reads onOpenChange

  if (pathname === "/chat" || !open) return null;

  const active = convs.find(c => c.id === activeId) ?? null;
  const goToPage = (href: string) => { onOpenChange(false); router.push(href); };

  function startChat(other: ChatMember) {
    const conv = createDirectConversation(me, other);
    setNewChat(false);
    setActiveId(conv.id);
  }

  const iconBtn = "h-10 w-10 shrink-0 text-secondary hover:text-primary";

  return (
    <div ref={panelRef} role="dialog" aria-label="Chats"
      className="flex h-[min(34rem,calc(100dvh-6rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-border bg-surface-card shadow-lg">
      {active ? (
        <MessageThread compact conv={active} messages={messages} myId={me.id}
          subtitle={active.kind === "group" ? `${active.members.length} members` : "Direct message"}
          onBack={() => setActiveId(null)} onInfo={() => goToPage(`/chat?c=${encodeURIComponent(active.id)}`)} onDelete={() => undefined}
          onSend={send} failed={failed} onDismissFailed={dismissFailed} onDeleteMessage={removeMessage}
          headerActions={(
            <>
              <Button variant="ghost" size="icon" className={iconBtn} aria-label="Open in Chats" title="Open in Chats"
                onClick={() => goToPage(`/chat?c=${encodeURIComponent(active.id)}`)}>
                <Maximize2 aria-hidden className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className={iconBtn} aria-label="Close chats" onClick={closeToLauncher}>
                <X aria-hidden className="h-5 w-5" />
              </Button>
            </>
          )} />
      ) : activeId && loaded ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <MessageSquare aria-hidden className="h-8 w-8 text-muted" />
          <p className="text-sm text-secondary">This conversation is gone. It may have been deleted, or you left it.</p>
          <Button variant="outline" onClick={() => setActiveId(null)}>Back to conversations</Button>
        </div>
      ) : (
        <>
          <header className="flex items-center gap-1 border-b border-border py-2 pl-4 pr-2">
            <h2 className="flex-1 text-base font-semibold text-primary">Chats</h2>
            <Button variant="ghost" size="icon" className={iconBtn} aria-label="New chat" title="New chat" onClick={() => setNewChat(true)}>
              <UserPlus aria-hidden className="h-5 w-5" />
            </Button>
            <Button variant="ghost" size="icon" className={iconBtn} aria-label="Close chats" onClick={closeToLauncher}>
              <X aria-hidden className="h-5 w-5" />
            </Button>
          </header>
          <div className="min-h-0 flex-1">
            <ConversationList loading={!loaded} conversations={visibleConversations(convs, me.id, query)} hasAny={convs.length > 0}
              myId={me.id} activeId={null} query={query} onQuery={setQuery} onOpen={setActiveId} onNewChat={() => setNewChat(true)}
              searchId="chat-panel-search" />
          </div>
          <div className="border-t border-border px-4 py-2 text-center">
            <Button variant="link" className="h-auto p-1 text-sm" onClick={() => goToPage("/chat")}>Open the Chats page</Button>
          </div>
        </>
      )}
      <NewChatDialog open={newChat} onOpenChange={setNewChat} onSelect={startChat} />
    </div>
  );
}
