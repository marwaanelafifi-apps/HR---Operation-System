"use client";

import { useEffect, useRef, useState } from "react";
import {
  deleteMessage, loadConversations, loadMessages, markConversationRead, onChatChanged, sendMessage,
  type ChatAttachment, type ChatMember, type ChatMessage, type Conversation,
} from "@/lib/chat-store";
import { sendFailureText } from "@/lib/chat-view";
import type { FailedSend } from "./message-thread";

/**
 * Conversations and the open thread for one person, kept live from the store. Shared by the Chats
 * page and the top-bar panel (Phase 7 A6) so both send, fail and delete the same way.
 *
 * The store listener is subscribed once, so it reads the open conversation and the person from refs
 * (CH-F1: reading state there kept the first render's value and the thread never reloaded).
 */
export function useChatData(me: ChatMember, activeId: string | null) {
  const [loaded, setLoaded] = useState(false);
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [failed, setFailed] = useState<Record<string, FailedSend[]>>({});
  const activeIdRef = useRef<string | null>(activeId);
  activeIdRef.current = activeId;
  const meRef = useRef(me);
  meRef.current = me;

  function refresh() {
    const myId = meRef.current.id;
    setConvs(loadConversations().filter(c => c.members.some(m => m.id === myId)));
    setLoaded(true);
    const openId = activeIdRef.current;
    if (!openId) { setMessages([]); return; }
    const msgs = loadMessages(openId);
    setMessages(msgs);
    // A message that arrives in the open thread is read; marking only when something is unread
    // keeps the store event from looping.
    if (msgs.some(m => m.senderId !== myId && !m.readBy.includes(myId))) markConversationRead(openId, myId);
  }

  // refresh reads refs only, so subscribing once per person is enough.
  useEffect(() => { if (me.id) refresh(); return onChatChanged(refresh); }, [me.id]);
  // Opening a conversation (click, link or browser back) loads it and marks it read.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh reads refs only
  useEffect(() => { if (me.id) refresh(); }, [activeId]);

  /** True when stored. A failure is kept on the thread with its reason; the caller keeps the draft. */
  function send(text: string, attachment?: ChatAttachment): boolean {
    const convId = activeIdRef.current;
    if (!convId) return false;
    const res = sendMessage(convId, meRef.current, text, attachment);
    setFailed(f => ({ ...f, [convId]: res.ok ? [] : [...(f[convId] ?? []), { msg: res.message, error: sendFailureText(!!attachment) }] }));
    return res.ok;
  }

  function dismissFailed(id: string) {
    const convId = activeIdRef.current;
    if (!convId) return;
    setFailed(f => ({ ...f, [convId]: (f[convId] ?? []).filter(x => x.msg.id !== id) }));
  }

  /** Delete your own message for everyone. */
  function removeMessage(msg: ChatMessage): boolean {
    return deleteMessage(msg.conversationId, msg.id, meRef.current.id);
  }

  return {
    loaded, convs, messages, send, dismissFailed, removeMessage,
    failed: activeId ? failed[activeId] ?? [] : [],
  };
}
