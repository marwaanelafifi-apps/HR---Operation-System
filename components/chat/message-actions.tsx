"use client";

import { AlertCircle, Copy, MoreHorizontal, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ChatMessage } from "@/lib/chat-store";
import { messageTime } from "@/lib/chat-view";
import { cn } from "@/lib/utils";

/**
 * Per-message menu (Phase 7 A5): Copy text, and Delete for your own messages. Shown on hover or
 * keyboard focus with a mouse; always shown on touch screens, where there is no hover.
 */
export function MessageActions({ msg, mine, canDelete, onCopy, onDelete }: {
  msg: ChatMessage;
  mine: boolean;
  canDelete: boolean;
  onCopy: (text: string) => void;
  onDelete: (msg: ChatMessage) => void;
}) {
  if (!msg.text && !canDelete) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon"
          className={cn(
            "h-8 w-8 shrink-0 self-center text-muted opacity-0 transition-opacity duration-fast hover:text-primary focus-visible:opacity-100 group-hover/msg:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100",
            mine ? "order-first" : "",
          )}
          aria-label={`Actions for the message sent at ${messageTime(msg.sentAt)}`}>
          <MoreHorizontal aria-hidden className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={mine ? "end" : "start"}>
        {msg.text && (
          <DropdownMenuItem onSelect={() => onCopy(msg.text)}>
            <Copy aria-hidden className="h-4 w-4" /> Copy text
          </DropdownMenuItem>
        )}
        {canDelete && (
          <DropdownMenuItem onSelect={() => onDelete(msg)} className="text-danger-700 dark:text-rose-300">
            <Trash2 aria-hidden className="h-4 w-4" /> Delete for everyone
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A message the browser could not save: never "Sent", says why, and can be dismissed. */
export function FailedMessage({ msg, error, onDismiss }: { msg: ChatMessage; error: string; onDismiss: () => void }) {
  return (
    <div className="flex justify-end">
      <div className="flex max-w-[85%] flex-col items-end gap-1 sm:max-w-[70%]">
        <div className="rounded-xl border border-dashed border-rose-300 bg-surface-card px-3 py-2 text-sm leading-relaxed text-primary dark:border-rose-800">
          {msg.text && <p dir="auto" className="whitespace-pre-wrap break-words text-start">{msg.text}</p>}
          {msg.attachment && <p className="text-xs text-secondary">Attachment: <bdi>{msg.attachment.name}</bdi></p>}
        </div>
        <div role="alert" className="flex items-start gap-1.5 px-1 text-xs text-danger-700 dark:text-rose-300">
          <AlertCircle aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
          <button type="button" onClick={onDismiss} aria-label="Dismiss this error"
            className="-my-1 ml-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
            <X aria-hidden className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
