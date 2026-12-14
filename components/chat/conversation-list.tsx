"use client";

import { MessageSquare, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { getConversationUnread, type Conversation } from "@/lib/chat-store";
import { conversationName, conversationPreview, convTimeLabel, unreadLabel } from "@/lib/chat-view";
import { cn } from "@/lib/utils";
import { GroupAvatar, MiniAvatar } from "./shared";

/** Left pane: search, then every conversation with its last message, time and unread count. */
export function ConversationList({ loading, conversations, hasAny, myId, activeId, query, onQuery, onOpen, onNewChat, searchId = "chat-search" }: {
  loading: boolean;
  conversations: Conversation[];
  /** Whether the viewer has any conversation at all (vs. none matching the search). */
  hasAny: boolean;
  myId: string;
  activeId: string | null;
  query: string;
  onQuery: (q: string) => void;
  onOpen: (id: string) => void;
  onNewChat: () => void;
  /** Unique id for the search field (the top-bar panel uses its own). */
  searchId?: string;
}) {
  return (
    <nav aria-label="Conversations" className="flex h-full min-h-0 flex-col">
      <div className="border-b border-border p-3">
        <label htmlFor={searchId} className="sr-only">Search conversations</label>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <Input id={searchId} type="search" value={query} onChange={e => onQuery(e.target.value)}
            placeholder="Search people, groups or last message" className="pl-9" autoComplete="off" />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="space-y-1 p-3" aria-busy="true" aria-label="Loading conversations">
            {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-14 w-full" />)}
          </div>
        ) : !hasAny ? (
          <EmptyState icon={<MessageSquare className="h-8 w-8" aria-hidden />} title="No conversations yet"
            description="Start a chat with a colleague. Messages stay in this browser in the prototype."
            action={<Button onClick={onNewChat}>New chat</Button>} />
        ) : conversations.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-secondary">No conversation matches &ldquo;{query}&rdquo;.</p>
        ) : (
          <ul>
            {conversations.map(c => {
              const name = conversationName(c, myId);
              const unread = getConversationUnread(c.id, myId);
              const active = c.id === activeId;
              const time = c.lastMessageAt ? convTimeLabel(c.lastMessageAt) : "";
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => onOpen(c.id)} aria-current={active ? "true" : undefined}
                    aria-label={`${name}${c.kind === "group" ? ", group" : ""}${unread > 0 ? `, ${unread} unread` : ""}. ${conversationPreview(c, myId)}${time ? `, ${time}` : ""}`}
                    className={cn("relative flex w-full items-center gap-3 px-3 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600",
                      active ? "bg-brand-50 dark:bg-brand-950" : "hover:bg-brand-25 dark:hover:bg-slate-800")}>
                    {active && <span aria-hidden className="absolute inset-y-2 left-0 w-1 rounded-r bg-brand-700 dark:bg-brand-400" />}
                    {c.kind === "group" ? <GroupAvatar size="md" /> : <MiniAvatar name={name} size="md" />}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={cn("truncate text-left text-sm", unread > 0 ? "font-semibold text-primary" : "font-medium text-primary")} dir="auto">{name}</span>
                        {time && <span className={cn("shrink-0 text-xs tabular-nums", unread > 0 ? "font-semibold text-brand-700 dark:text-brand-300" : "text-muted")}>{time}</span>}
                      </span>
                      <span className="mt-0.5 flex items-center justify-between gap-2">
                        <span className={cn("truncate text-left text-sm", unread > 0 ? "text-primary" : "text-secondary", !c.lastMessageAt && "italic")} dir="auto">{conversationPreview(c, myId)}</span>
                        {unread > 0 && (
                          <span aria-hidden className="min-w-[1.25rem] shrink-0 rounded-full bg-brand-700 px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums text-white">
                            {unreadLabel(unread)}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </nav>
  );
}
