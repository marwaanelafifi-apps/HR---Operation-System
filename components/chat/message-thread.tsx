"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, CheckCheck, Info, MessageSquare, MoreVertical, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Lightbox, type PreviewItem } from "@/components/recruitment/ui";
import type { ChatAttachment, ChatMessage, Conversation } from "@/lib/chat-store";
import { canDeleteMessage, conversationName, groupMessages, messageTime, readState } from "@/lib/chat-view";
import { fmtWeekdayDateYear, localDateISO } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AttachmentBubble } from "./attachments";
import { Composer } from "./composer";
import { FailedMessage, MessageActions } from "./message-actions";
import { GroupAvatar, MiniAvatar } from "./shared";

export type FailedSend = { msg: ChatMessage; error: string };

/**
 * Right pane: who the chat is with, the messages by day, and the composer. Messages the browser
 * could not save are shown last with their error (never "Sent"); each saved message has a menu
 * (copy, delete your own, confirmed here). `compact` is the top-bar panel: Back always shows and
 * `headerActions` replace the conversation menu.
 */
export function MessageThread({ conv, messages, myId, subtitle, onBack, onInfo, onDelete, onSend, failed = [], onDismissFailed, onDeleteMessage, compact = false, headerActions }: {
  conv: Conversation;
  messages: ChatMessage[];
  myId: string;
  subtitle: string;
  onBack: () => void;
  onInfo: () => void;
  onDelete: () => void;
  /** True when the message was stored; false keeps the draft in the composer. */
  onSend: (text: string, attachment?: ChatAttachment) => boolean;
  failed?: FailedSend[];
  onDismissFailed?: (id: string) => void;
  /** Called after the person confirms; true when deleted. */
  onDeleteMessage?: (msg: ChatMessage) => boolean;
  compact?: boolean;
  headerActions?: ReactNode;
}) {
  const name = conversationName(conv, myId);
  const days = useMemo(() => groupMessages(messages, myId), [messages, myId]);
  const lastMine = [...messages].reverse().find(m => m.senderId === myId);
  const [preview, setPreview] = useState<PreviewItem | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const firstPaint = useRef(true);

  // Open a conversation at its newest message; then follow new ones smoothly.
  useEffect(() => { firstPaint.current = true; }, [conv.id]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: firstPaint.current ? "auto" : "smooth" });
    firstPaint.current = false;
  }, [messages.length, failed.length, conv.id]);

  const openImage = (att: ChatAttachment) => setPreview({ src: att.data, title: att.name, filename: att.name });
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [announce, setAnnounce] = useState("");
  const copy = (text: string) => {
    const failedCopy = () => setAnnounce("This browser did not allow copying. Select the text instead.");
    if (!navigator.clipboard) { failedCopy(); return; }
    navigator.clipboard.writeText(text).then(() => setAnnounce("Copied."), failedCopy);
  };

  return (
    <section aria-labelledby="thread-title" className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-2 border-b border-border px-2 py-2 sm:px-3">
        <Button variant="ghost" size="icon" className={cn("h-11 w-11 shrink-0", !compact && "lg:hidden")} aria-label="Back to conversations" onClick={onBack}>
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </Button>
        {conv.kind === "group" ? <GroupAvatar size="md" /> : <MiniAvatar name={name} size="md" />}
        <div className="min-w-0 flex-1">
          <h2 id="thread-title" dir="auto" className="truncate text-left text-base font-semibold text-primary">{name}</h2>
          {subtitle && <p className="truncate text-xs text-secondary">{subtitle}</p>}
        </div>
        {headerActions ?? (conv.kind === "group" ? (
          <Button variant="outline" size="sm" className="h-10 shrink-0" onClick={onInfo}>
            <Info aria-hidden className="h-4 w-4" /> <span className="hidden sm:inline">Group info</span><span className="sr-only sm:hidden">Group info</span>
          </Button>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={`Options for the chat with ${name}`}>
                <MoreVertical aria-hidden className="h-5 w-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onDelete} className="text-danger-700 dark:text-rose-300">
                <Trash2 aria-hidden className="h-4 w-4" /> Delete conversation
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ))}
      </header>
      <p role="status" aria-live="polite" className="sr-only">{announce}</p>

      <div ref={scrollRef} role="log" aria-live="polite" aria-label={`Messages with ${name}`} tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto bg-surface-page px-3 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 sm:px-5">
        {messages.length === 0 && failed.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <MessageSquare aria-hidden className="h-8 w-8 text-muted" />
            <p className="text-sm text-secondary">No messages yet. Write the first one below.</p>
          </div>
        ) : days.map(day => (
          <div key={day.ds} className="space-y-3">
            <div role="separator" aria-label={day.label} className="sticky top-0 z-10 flex justify-center pt-1">
              <span className="rounded-full border border-border bg-surface-card px-3 py-0.5 text-xs font-medium text-secondary shadow-sm">{day.label}</span>
            </div>
            {day.runs.map(run => (
              <div key={run.messages[0].id} className={cn("flex items-end gap-2", run.mine ? "justify-end" : "justify-start")}>
                {!run.mine && <MiniAvatar name={run.senderName} size="xs" className="mb-5" />}
                <div className={cn("flex max-w-[85%] flex-col gap-0.5 sm:max-w-[70%]", run.mine ? "items-end" : "items-start")}>
                  {!run.mine && conv.kind === "group" && <span dir="auto" className="px-1 text-xs font-medium text-secondary"><bdi>{run.senderName}</bdi></span>}
                  {run.messages.map((msg, i) => {
                    const first = i === 0;
                    const last = i === run.messages.length - 1;
                    return (
                      <div key={msg.id} className={cn("group/msg flex max-w-full items-center gap-1", run.mine ? "justify-end" : "justify-start")}>
                        <div title={`${fmtWeekdayDateYear(localDateISO(new Date(msg.sentAt)))}, ${messageTime(msg.sentAt)}`}
                          className={cn("min-w-0 rounded-xl px-3 py-2 text-sm leading-relaxed",
                            run.mine ? "bg-brand-700 text-white" : "border border-border bg-surface-card text-primary",
                            run.mine ? (first ? "" : "rounded-tr-sm") + (last ? "" : " rounded-br-sm") : (first ? "" : "rounded-tl-sm") + (last ? "" : " rounded-bl-sm"))}>
                          {msg.text && <p dir="auto" className="whitespace-pre-wrap break-words text-start">{msg.text}</p>}
                          {msg.attachment && <AttachmentBubble att={msg.attachment} mine={run.mine} onOpenImage={openImage} />}
                        </div>
                        {onDeleteMessage && (
                          <MessageActions msg={msg} mine={run.mine} canDelete={canDeleteMessage(msg, myId)} onCopy={copy} onDelete={setDeleting} />
                        )}
                      </div>
                    );
                  })}
                  <span className="flex items-center gap-1 px-1 text-xs text-muted">
                    <span className="tabular-nums">{messageTime(run.messages[run.messages.length - 1].sentAt)}</span>
                    {lastMine && run.messages.some(m => m.id === lastMine.id) && (
                      readState(lastMine, conv, myId) === "read"
                        ? <span className="flex items-center gap-0.5 text-brand-700 dark:text-brand-300"><CheckCheck aria-hidden className="h-3.5 w-3.5" />{conv.kind === "group" ? "Read by all" : "Read"}</span>
                        : <span className="flex items-center gap-0.5"><Check aria-hidden className="h-3.5 w-3.5" />Sent</span>
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ))}
        {failed.length > 0 && (
          <div className="mt-3 space-y-3">
            {failed.map(f => <FailedMessage key={f.msg.id} msg={f.msg} error={f.error} onDismiss={() => onDismissFailed?.(f.msg.id)} />)}
          </div>
        )}
      </div>

      <Composer placeholder={`Message ${name.split(" ")[0]}`} recipient={name} onSend={onSend} hideHint={compact} />
      <Lightbox preview={preview} onClose={() => setPreview(null)} />
      <ConfirmDialog open={!!deleting} onOpenChange={o => { if (!o) setDeleting(null); }}
        title="Delete this message for everyone?"
        description="It is removed from this conversation for every member. This cannot be undone."
        confirmLabel="Delete message"
        onConfirm={() => {
          if (deleting && onDeleteMessage) setAnnounce(onDeleteMessage(deleting) ? "Message deleted." : "The message could not be deleted. Try again.");
          setDeleting(null);
        }} />
    </section>
  );
}
