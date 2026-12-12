/**
 * Chat screen rules (Phase 6e Step B). Pure: no storage, no React. Shared by /chat and the top-bar panel.
 * Store shape and keys are unchanged (lib/chat-store.ts).
 */
import type { ChatMessage, Conversation } from "./chat-store";
import { addDaysISO, fmtWeekdayDateYear, localDateISO } from "./format";

/** Messages from one person within this gap form one run (one name and avatar). */
export const RUN_GAP_MS = 5 * 60 * 1000;

export type MessageRun = { senderId: string; senderName: string; mine: boolean; messages: ChatMessage[] };
export type DayGroup = { ds: string; label: string; runs: MessageRun[] };

/** "Today" / "Yesterday" / "Sat, Dec 5, 2026" for a day separator. */
export function chatDayLabel(ds: string, now: Date = new Date()): string {
  const today = localDateISO(now);
  if (ds === today) return "Today";
  if (ds === addDaysISO(-1, localDateISO(now))) return "Yesterday";
  return fmtWeekdayDateYear(ds);
}

/** Messages (oldest first) → days → runs of one sender. */
export function groupMessages(messages: ChatMessage[], myId: string, now: Date = new Date()): DayGroup[] {
  const days: DayGroup[] = [];
  for (const m of messages) {
    const ds = localDateISO(new Date(m.sentAt));
    let day = days[days.length - 1];
    if (!day || day.ds !== ds) { day = { ds, label: chatDayLabel(ds, now), runs: [] }; days.push(day); }
    const run = day.runs[day.runs.length - 1];
    const last = run?.messages[run.messages.length - 1];
    if (run && run.senderId === m.senderId && last && new Date(m.sentAt).getTime() - new Date(last.sentAt).getTime() < RUN_GAP_MS) {
      run.messages.push(m);
    } else {
      day.runs.push({ senderId: m.senderId, senderName: m.senderName, mine: m.senderId === myId, messages: [m] });
    }
  }
  return days;
}

/** Time in the conversation list: "9:05 AM" today, "Yesterday", weekday this week, else "Dec 5". */
export function convTimeLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const ds = localDateISO(d);
  if (ds === localDateISO(now)) return d.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
  if (ds === addDaysISO(-1, localDateISO(now))) return "Yesterday";
  if (ds > addDaysISO(-7, localDateISO(now))) return d.toLocaleDateString("en", { weekday: "short" });
  return d.toLocaleDateString("en", { month: "short", day: "numeric" });
}

/** "9:05 AM" next to a message. */
export function messageTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
}

/** Display name of a conversation from one member's side. */
export function conversationName(c: Conversation, myId: string): string {
  if (c.kind === "group") return c.name;
  return c.members.find(m => m.id !== myId)?.name ?? "Unknown";
}

/** Last message line in the list: "You: …" for your own, "Nour: …" in groups, "Attachment" when there is no text. */
export function conversationPreview(c: Conversation, myId: string): string {
  if (!c.lastMessageAt) return "No messages yet";
  const text = c.lastMessageText?.trim() || "Attachment";
  if (c.lastMessageSenderId === myId) return `You: ${text}`;
  if (c.kind === "group") {
    const who = c.members.find(m => m.id === c.lastMessageSenderId)?.name.split(" ")[0];
    return who ? `${who}: ${text}` : text;
  }
  return text;
}

/** The viewer's conversations, newest activity first, matched by name, member or last message. */
export function visibleConversations(all: Conversation[], myId: string, query = ""): Conversation[] {
  const q = query.trim().toLowerCase();
  return all
    .filter(c => c.members.some(m => m.id === myId))
    .filter(c => !q
      || conversationName(c, myId).toLowerCase().includes(q)
      || c.members.some(m => m.id !== myId && m.name.toLowerCase().includes(q))
      || (c.lastMessageText ?? "").toLowerCase().includes(q))
    .sort((a, b) => (b.lastMessageAt ?? b.createdAt).localeCompare(a.lastMessageAt ?? a.createdAt));
}

/** "Read" when every other member has read your message, else "Sent". */
export function readState(m: ChatMessage, c: Conversation, myId: string): "read" | "sent" {
  return c.members.every(x => x.id === myId || m.readBy.includes(x.id)) ? "read" : "sent";
}

/** Shown on an unread badge: 1–9, then "9+". */
export function unreadLabel(n: number): string {
  return n > 9 ? "9+" : String(n);
}

/** Enter sends; Shift+Enter (and IME composition) adds a new line. */
export function composerShouldSend(e: { key: string; shiftKey: boolean; isComposing?: boolean }): boolean {
  return e.key === "Enter" && !e.shiftKey && !e.isComposing;
}

/** A message can be sent when it has text or an attachment. */
export function canSend(draft: string, hasAttachment: boolean): boolean {
  return draft.trim().length > 0 || hasAttachment;
}

export const MAX_ATTACH_BYTES = 2 * 1024 * 1024;

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Refusal for a file over the limit, or null. */
export function attachmentError(size: number): string | null {
  return size > MAX_ATTACH_BYTES ? `That file is ${fmtBytes(size)}; the limit is 2 MB.` : null;
}
