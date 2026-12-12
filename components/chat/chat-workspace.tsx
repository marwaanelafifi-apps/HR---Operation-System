"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Edit2, MessageSquare, Search, Trash2, UserPlus, Users, Check, CheckCheck } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { loadEmployees } from "@/lib/employees-store";
import { isFullAccessRole } from "@/lib/leads-store";
import {
  loadConversations, loadMessages, sendMessage, markConversationRead,
  createDirectConversation, createGroupConversation, updateGroupConversation,
  deleteConversation, getConversationUnread, convDisplayName,
  onChatChanged,
  type Conversation, type ChatMessage, type ChatMember, type ChatAttachment,
} from "@/lib/chat-store";
import { AttachmentBubble } from "./attachments";
import { ConfirmDeleteModal, GroupModal, NewDMModal } from "./chat-dialogs";
import { Composer } from "./composer";
import { GroupAvatar, MiniAvatar, fmtFull, fmtTime } from "./shared";

export function ChatWorkspace() {
  const identity = useIdentity();
  const me: ChatMember = { id: identity.employeeId, name: identity.employeeName };
  const canCreateGroup = isFullAccessRole(identity.employeeRole);

  const [convs, setConvs] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [search, setSearch] = useState("");
  const [showNewDM, setShowNewDM] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [editGroup, setEditGroup] = useState<Conversation | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showMembers, setShowMembers] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  // The store listener is subscribed once, so it reads the open conversation from a ref: reading the
  // `activeId` state there kept the first render's value (null) and the open thread never reloaded
  // after a send or an incoming message (Phase 6e critique CH-F1).
  const activeIdRef = useRef<string | null>(null);
  activeIdRef.current = activeId;

  function refresh() {
    const all = loadConversations().filter(c => c.members.some(m => m.id === me.id));
    all.sort((a, b) => (b.lastMessageAt ?? b.createdAt).localeCompare(a.lastMessageAt ?? a.createdAt));
    setConvs(all);
    const openId = activeIdRef.current;
    if (!openId) return;
    const msgs = loadMessages(openId);
    setMessages(msgs);
    // A message that arrives in the open thread is read; marking only when something is unread
    // keeps the store event from looping.
    if (msgs.some(m => m.senderId !== me.id && !m.readBy.includes(me.id))) markConversationRead(openId, me.id);
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { refresh(); }, [identity.employeeId]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { const unsub = onChatChanged(refresh); return unsub; }, [identity.employeeId]);

  useEffect(() => {
    if (!activeId) return;
    setMessages(loadMessages(activeId));
    markConversationRead(activeId, me.id);
    setShowMembers(false);
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "instant" }), 50);
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const activeConv = convs.find(c => c.id === activeId) ?? null;
  const myConvs = convs.filter(c => {
    const name = convDisplayName(c, me.id);
    return name.toLowerCase().includes(search.toLowerCase());
  });


  function handleSend(text: string, attachment?: ChatAttachment) {
    if (!activeId) return;
    sendMessage(activeId, me, text, attachment);
  }

  function openConv(id: string) {
    setActiveId(id);
    setSidebarOpen(false);
  }

  function handleNewDM(other: ChatMember) {
    const conv = createDirectConversation(me, other);
    setShowNewDM(false);
    setActiveId(conv.id);
    setSidebarOpen(false);
  }

  function handleCreateGroup(name: string, members: ChatMember[]) {
    const conv = createGroupConversation(name, members, me);
    setShowNewGroup(false);
    setActiveId(conv.id);
    setSidebarOpen(false);
  }

  function handleEditGroup(name: string, members: ChatMember[]) {
    if (!editGroup) return;
    const withMe = members.some(m => m.id === me.id) ? members : [me, ...members];
    updateGroupConversation(editGroup.id, name, withMe);
    setEditGroup(null);
  }

  function handleDelete(id: string) {
    deleteConversation(id);
    setDeletingId(null);
    if (activeId === id) { setActiveId(null); setSidebarOpen(true); }
  }

  // ── Sidebar ────────────────────────────────────────────────────────────────
  const sidebar = (
    <div className="flex h-full flex-col border-r border-brand-100 dark:border-slate-700 bg-white dark:bg-slate-900">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-brand-100 dark:border-slate-700 px-4 py-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">Chats</h2>
        <div className="flex items-center gap-1">
          <button onClick={() => setShowNewDM(true)} title="New direct message"
            className="rounded-lg p-1.5 text-slate-400 hover:text-brand-700 dark:hover:text-brand-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
            <UserPlus className="h-4 w-4" />
          </button>
          {canCreateGroup && (
            <button onClick={() => setShowNewGroup(true)} title="New group"
              className="rounded-lg p-1.5 text-slate-400 hover:text-brand-700 dark:hover:text-brand-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
              <Users className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
      {/* Search */}
      <div className="px-3 py-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search…"
            className="w-full rounded-xl border border-brand-100 bg-slate-50 pl-7 pr-3 py-1.5 text-xs placeholder:text-slate-400 focus:border-brand-700 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
        </div>
      </div>
      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {myConvs.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-3 py-16 px-4 text-center">
            <MessageSquare className="h-8 w-8 text-slate-200 dark:text-slate-700" />
            <p className="text-xs text-slate-400">No conversations yet.<br />Start a DM or create a group.</p>
          </div>
        )}
        {myConvs.map(c => {
          const name = convDisplayName(c, me.id);
          const unread = getConversationUnread(c.id, me.id);
          const isActive = c.id === activeId;
          return (
            <button key={c.id} onClick={() => openConv(c.id)}
              className={`group relative flex w-full items-center gap-3 px-3 py-3 text-left transition ${isActive ? "bg-brand-700/8 dark:bg-brand-300/8" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"}`}>
              {c.kind === "direct" ? <MiniAvatar name={name} /> : <GroupAvatar />}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-1">
                  <p className={`truncate text-sm ${unread > 0 ? "font-bold text-slate-900 dark:text-white" : "font-medium text-slate-700 dark:text-slate-200"}`}>{name}</p>
                  {c.lastMessageAt && <span className="shrink-0 text-[10px] text-slate-400">{fmtTime(c.lastMessageAt)}</span>}
                </div>
                <p className={`truncate text-xs mt-0.5 ${unread > 0 ? "font-semibold text-slate-700 dark:text-slate-200" : "text-slate-400"}`}>
                  {c.lastMessageText ? (c.lastMessageSenderId === me.id ? `You: ${c.lastMessageText}` : c.lastMessageText) : <span className="italic">No messages yet</span>}
                </p>
              </div>
              {unread > 0 && (
                <span className="shrink-0 rounded-full bg-brand-700 dark:bg-brand-300 text-white dark:text-slate-900 text-[10px] font-bold px-1.5 py-0.5 min-w-[18px] text-center">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  // ── Chat panel ─────────────────────────────────────────────────────────────
  const chatPanel = activeConv ? (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-brand-100 dark:border-slate-700 px-4 py-3">
        <button className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:text-slate-600" onClick={() => setSidebarOpen(true)}>
          <ChevronDown className="h-4 w-4 rotate-90" />
        </button>
        {activeConv.kind === "direct"
          ? <MiniAvatar name={convDisplayName(activeConv, me.id)} size="md" />
          : <GroupAvatar size="md" />
        }
        <div className="flex-1 min-w-0">
          <p className="font-bold text-slate-900 dark:text-white truncate">{convDisplayName(activeConv, me.id)}</p>
          <p className="text-xs text-slate-400">
            {activeConv.kind === "group"
              ? `${activeConv.members.length} members`
              : loadEmployees().find(e => e.id === activeConv.members.find(m => m.id !== me.id)?.id)?.role ?? ""}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {activeConv.kind === "group" && (
            <>
              <button onClick={() => setShowMembers(v => !v)} title="Members"
                className={`rounded-lg p-1.5 transition ${showMembers ? "bg-brand-700/10 text-brand-700 dark:text-brand-300" : "text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"}`}>
                <Users className="h-4 w-4" />
              </button>
              <button onClick={() => setEditGroup(activeConv)} title="Edit group"
                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
                <Edit2 className="h-4 w-4" />
              </button>
            </>
          )}
          <button onClick={() => setDeletingId(activeConv.id)} title="Delete conversation"
            className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-2 h-full text-center">
              <MessageSquare className="h-8 w-8 text-slate-200 dark:text-slate-700" />
              <p className="text-xs text-slate-400">No messages yet. Say hello!</p>
            </div>
          )}
          {messages.map((msg, i) => {
            const isMe = msg.senderId === me.id;
            const prevMsg = messages[i - 1];
            const sameGroup = prevMsg && prevMsg.senderId === msg.senderId &&
              new Date(msg.sentAt).getTime() - new Date(prevMsg.sentAt).getTime() < 60000 * 5;
            const allRead = activeConv.members.every(m => m.id === me.id || msg.readBy.includes(m.id));
            return (
              <div key={msg.id} className={`flex ${isMe ? "justify-end" : "justify-start"} ${sameGroup ? "mt-0.5" : "mt-3"}`}>
                {!isMe && !sameGroup && (
                  <div className="mr-2 mt-auto">
                    <MiniAvatar name={msg.senderName} size="xs" />
                  </div>
                )}
                {!isMe && sameGroup && <div className="mr-2 w-6" />}
                <div className={`max-w-[72%] ${isMe ? "items-end" : "items-start"} flex flex-col`}>
                  {!isMe && !sameGroup && (
                    <span className="mb-1 text-[10px] font-semibold text-slate-500 ml-1">{msg.senderName}</span>
                  )}
                  <div className={`group relative rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                    isMe
                      ? "rounded-tr-sm bg-brand-700 text-white"
                      : "rounded-tl-sm bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white"
                  }`}>
                    {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
                    {msg.attachment && <AttachmentBubble att={msg.attachment} light={isMe} />}
                    <div className={`mt-0.5 flex items-center gap-1 ${isMe ? "justify-end" : "justify-start"}`}>
                      <span className={`text-[10px] ${isMe ? "text-white/60" : "text-slate-400"}`}>{fmtTime(msg.sentAt)}</span>
                      {isMe && (allRead
                        ? <CheckCheck className="h-3 w-3 text-white/70" />
                        : <Check className="h-3 w-3 text-white/50" />
                      )}
                    </div>
                    <span className="pointer-events-none absolute bottom-full mb-1 hidden group-hover:block left-0 rounded-lg bg-slate-900 px-2 py-1 text-[10px] text-white whitespace-nowrap z-10">
                      {fmtFull(msg.sentAt)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {/* Members panel */}
        {showMembers && activeConv.kind === "group" && (
          <div className="w-52 shrink-0 border-l border-brand-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 overflow-y-auto p-3 space-y-1">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">Members · {activeConv.members.length}</p>
            {activeConv.members.map(m => (
              <div key={m.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5">
                <MiniAvatar name={m.name} size="xs" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">{m.name}</p>
                  {m.id === activeConv.createdById && <p className="text-[9px] text-brand-700 dark:text-brand-300 font-semibold">Admin</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Composer key="composer" placeholder={`Message ${convDisplayName(activeConv, me.id)}…`} onSend={handleSend} />
    </div>
  ) : (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-slate-50 dark:bg-slate-900/50">
      <div className="rounded-full bg-brand-700/8 dark:bg-brand-300/8 p-6">
        <MessageSquare className="h-10 w-10 text-brand-700 dark:text-brand-300" />
      </div>
      <div className="text-center">
        <p className="font-semibold text-slate-700 dark:text-slate-200">Welcome to Chats</p>
        <p className="mt-1 text-sm text-slate-400">Select a conversation or start a new one.</p>
      </div>
      <div className="flex gap-2">
        <button onClick={() => { setShowNewDM(true); setSidebarOpen(true); }}
          className="flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 transition">
          <UserPlus className="h-4 w-4" /> New Message
        </button>
        {canCreateGroup && (
          <button onClick={() => { setShowNewGroup(true); setSidebarOpen(true); }}
            className="flex items-center gap-2 rounded-xl border border-brand-100 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition">
            <Users className="h-4 w-4" /> New Group
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-[calc(100vh-9rem)] overflow-hidden rounded-2xl border border-brand-100 dark:border-slate-700 shadow-sm">
      {/* Sidebar — always visible on lg, toggle on mobile */}
      <div className={`${sidebarOpen ? "flex" : "hidden"} lg:flex w-full lg:w-72 xl:w-80 shrink-0 flex-col`}>
        {sidebar}
      </div>
      {/* Chat panel */}
      <div className={`${!sidebarOpen || activeId ? "flex" : "hidden"} lg:flex flex-1 flex-col min-w-0`}>
        {chatPanel}
      </div>

      {/* Modals */}
      {showNewDM && <NewDMModal onSelect={handleNewDM} onClose={() => setShowNewDM(false)} />}
      {showNewGroup && <GroupModal onConfirm={handleCreateGroup} onClose={() => setShowNewGroup(false)} />}
      {editGroup && (
        <GroupModal
          initial={{ name: editGroup.name, members: editGroup.members.filter(m => m.id !== me.id) }}
          onConfirm={handleEditGroup}
          onClose={() => setEditGroup(null)}
        />
      )}
      {deletingId && (
        <ConfirmDeleteModal
          label={convDisplayName(convs.find(c => c.id === deletingId)!, me.id)}
          onConfirm={() => handleDelete(deletingId)}
          onClose={() => setDeletingId(null)}
        />
      )}
    </div>
  );
}
