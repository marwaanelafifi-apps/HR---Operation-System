"use client";

import { canDeleteConversation, canDeleteMessage, canLeaveGroup, canManageGroup, lastMessageFields } from "./chat-view";
import { uid } from "./ids";
import { repairStoreIds } from "./store-id-migration";

// Chat store — localStorage-based prototype.
// Messages are per-browser; identity switching in the same browser simulates cross-user messaging.

export type ChatMember = { id: string; name: string };

export type Conversation = {
  id: string;
  kind: "direct" | "group";
  name: string;           // group name; for DM: empty (derived at render time)
  members: ChatMember[];
  createdAt: string;      // ISO
  createdById: string;
  createdByName: string;
  lastMessageAt?: string;
  lastMessageText?: string;
  lastMessageSenderId?: string;
};

export type ChatAttachment = {
  name: string;
  type: string;    // MIME type e.g. "image/png", "application/pdf"
  size: number;    // bytes
  data: string;    // base64 data URL
};

export type ChatMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  text: string;
  sentAt: string;         // ISO
  readBy: string[];       // employeeIds who have read it
  attachment?: ChatAttachment;
};

// ── Keys ──────────────────────────────────────────────────────────────────────
const CONVS_KEY = "opshub_chat_conversations_v1";
const MSG_KEY = (id: string) => `opshub_chat_messages_v1_${id}`;
const CHAT_CHANGED = "opshub_chat_changed";

// ── Helpers ───────────────────────────────────────────────────────────────────
function dispatch() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHAT_CHANGED));
}

export function onChatChanged(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CHAT_CHANGED, cb);
  return () => window.removeEventListener(CHAT_CHANGED, cb);
}

// ── Conversations ─────────────────────────────────────────────────────────────
export function loadConversations(): Conversation[] {
  repairStoreIds();
  try { return JSON.parse(window.localStorage.getItem(CONVS_KEY) ?? "[]"); }
  catch { return []; }
}

function saveConversations(convs: Conversation[]): boolean {
  let ok = true;
  try { window.localStorage.setItem(CONVS_KEY, JSON.stringify(convs)); } catch { ok = false; }
  dispatch();
  return ok;
}

export function createDirectConversation(me: ChatMember, other: ChatMember): Conversation {
  const existing = loadConversations().find(
    c => c.kind === "direct" && c.members.some(m => m.id === me.id) && c.members.some(m => m.id === other.id)
  );
  if (existing) return existing;
  const conv: Conversation = {
    id: `dm-${[me.id, other.id].sort().join("-")}`,
    kind: "direct",
    name: "",
    members: [me, other],
    createdAt: new Date().toISOString(),
    createdById: me.id,
    createdByName: me.name,
  };
  saveConversations([...loadConversations(), conv]);
  return conv;
}

export function createGroupConversation(name: string, members: ChatMember[], creator: ChatMember): Conversation {
  const all = members.some(m => m.id === creator.id) ? members : [creator, ...members];
  const conv: Conversation = {
    id: uid("grp"),
    kind: "group",
    name,
    members: all,
    createdAt: new Date().toISOString(),
    createdById: creator.id,
    createdByName: creator.name,
  };
  saveConversations([...loadConversations(), conv]);
  return conv;
}

/** Who is acting: groups are edited / deleted only by their creator or a CEO / Owner (Phase 7 A2). */
export type ChatActor = { id: string; role: string };

/** Rename / change members. Refused (false) unless the actor manages the group. */
export function updateGroupConversation(id: string, name: string, members: ChatMember[], actor: ChatActor): boolean {
  const convs = loadConversations();
  const conv = convs.find(c => c.id === id);
  if (!conv || !canManageGroup(conv, actor)) return false;
  return saveConversations(convs.map(c => c.id === id ? { ...c, name, members } : c));
}

/** Delete a conversation: any member of a direct chat; a group only by its creator or a CEO / Owner. */
export function deleteConversation(id: string, actor: ChatActor): boolean {
  const conv = loadConversations().find(c => c.id === id);
  if (!conv || !canDeleteConversation(conv, actor)) return false;
  saveConversations(loadConversations().filter(c => c.id !== id));
  try { window.localStorage.removeItem(MSG_KEY(id)); } catch { /* noop */ }
  dispatch();
  return true;
}

/** A member (not the creator) leaves a group; its messages stay for the others. */
export function leaveGroup(id: string, memberId: string): boolean {
  const convs = loadConversations();
  const conv = convs.find(c => c.id === id);
  if (!conv || !canLeaveGroup(conv, memberId)) return false;
  return saveConversations(convs.map(c => c.id === id ? { ...c, members: c.members.filter(m => m.id !== memberId) } : c));
}

// ── Messages ──────────────────────────────────────────────────────────────────
export function loadMessages(conversationId: string): ChatMessage[] {
  try { return JSON.parse(window.localStorage.getItem(MSG_KEY(conversationId)) ?? "[]"); }
  catch { return []; }
}

/** False when the browser refused the write (for example, storage full). */
function saveMessages(conversationId: string, messages: ChatMessage[]): boolean {
  try { window.localStorage.setItem(MSG_KEY(conversationId), JSON.stringify(messages)); return true; } catch { return false; }
}

/** `ok: false` means nothing was stored: the caller keeps the draft and never shows "Sent" (Phase 7 A5). */
export type SendResult = { ok: true; message: ChatMessage } | { ok: false; message: ChatMessage };

export function sendMessage(conversationId: string, sender: ChatMember, text: string, attachment?: ChatAttachment): SendResult {
  const msg: ChatMessage = {
    id: uid("msg"),
    conversationId,
    senderId: sender.id,
    senderName: sender.name,
    text: text.trim(),
    sentAt: new Date().toISOString(),
    readBy: [sender.id],
    ...(attachment ? { attachment } : {}),
  };
  if (!saveMessages(conversationId, [...loadMessages(conversationId), msg])) return { ok: false, message: msg };
  // Update conversation lastMessage
  const convs = loadConversations().map(c =>
    c.id === conversationId
      ? { ...c, lastMessageAt: msg.sentAt, lastMessageText: msg.text, lastMessageSenderId: sender.id }
      : c
  );
  saveConversations(convs);
  return { ok: true, message: msg };
}

/** Delete your own message for everyone; the conversation's last-message line follows. */
export function deleteMessage(conversationId: string, messageId: string, actorId: string): boolean {
  const msgs = loadMessages(conversationId);
  const target = msgs.find(m => m.id === messageId);
  if (!target || !canDeleteMessage(target, actorId)) return false;
  const rest = msgs.filter(m => m.id !== messageId);
  if (!saveMessages(conversationId, rest)) return false;
  saveConversations(loadConversations().map(c => c.id === conversationId ? { ...c, ...lastMessageFields(rest) } : c));
  return true;
}

export function markConversationRead(conversationId: string, employeeId: string) {
  const msgs = loadMessages(conversationId).map(m =>
    m.readBy.includes(employeeId) ? m : { ...m, readBy: [...m.readBy, employeeId] }
  );
  saveMessages(conversationId, msgs);
  dispatch();
}

export function getUnreadCount(employeeId: string): number {
  const convs = loadConversations().filter(c => c.members.some(m => m.id === employeeId));
  return convs.reduce((total, c) => {
    const unread = loadMessages(c.id).filter(m => m.senderId !== employeeId && !m.readBy.includes(employeeId)).length;
    return total + (unread > 0 ? 1 : 0); // count conversations with unread, not messages
  }, 0);
}

export function getConversationUnread(conversationId: string, employeeId: string): number {
  return loadMessages(conversationId).filter(
    m => m.senderId !== employeeId && !m.readBy.includes(employeeId)
  ).length;
}

/** Display name for a conversation from a given member's perspective. */
export function convDisplayName(conv: Conversation, myId: string): string {
  if (conv.kind === "group") return conv.name;
  const other = conv.members.find(m => m.id !== myId);
  return other?.name ?? "Unknown";
}
