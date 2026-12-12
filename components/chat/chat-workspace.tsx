"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MessageSquare, UserPlus, Users } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { loadEmployees } from "@/lib/employees-store";
import { isFullAccessRole } from "@/lib/leads-store";
import {
  createDirectConversation, createGroupConversation, deleteConversation, deleteMessage, leaveGroup, loadConversations,
  loadMessages, markConversationRead, onChatChanged, sendMessage, updateGroupConversation,
  type ChatAttachment, type ChatMember, type ChatMessage, type Conversation,
} from "@/lib/chat-store";
import {
  canLeaveGroup, canManageGroup, conversationName, groupMembersAfterEdit, sendFailureText, visibleConversations,
} from "@/lib/chat-view";
import { cn } from "@/lib/utils";
import { GroupDialog, NewChatDialog } from "./chat-dialogs";
import { ConversationList } from "./conversation-list";
import { GroupInfoSheet } from "./group-info-sheet";
import { MessageThread, type FailedSend } from "./message-thread";

/**
 * Chats: conversations on the left and the open thread on the right (≥ 1024 px); one pane with
 * Back below. The open conversation is in ?c= so a reload or a link from the top-bar panel opens it.
 * Group creation stays with full-access roles; a group is edited or deleted by its creator or a
 * CEO / Owner, and other members can leave it (Phase 7 A2). A message the browser could not save
 * stays visible with its error and the draft is kept (Phase 7 A5).
 */
export function ChatWorkspace() {
  const identity = useIdentity();
  const me: ChatMember = { id: identity.employeeId, name: identity.employeeName };
  const canCreateGroup = isFullAccessRole(identity.employeeRole);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeId = searchParams.get("c");

  const [loaded, setLoaded] = useState(false);
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [query, setQuery] = useState("");
  const [newChat, setNewChat] = useState(false);
  const [newGroup, setNewGroup] = useState(false);
  const [editing, setEditing] = useState<Conversation | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [deleting, setDeleting] = useState<Conversation | null>(null);
  const [leaving, setLeaving] = useState<Conversation | null>(null);
  const [deletingMsg, setDeletingMsg] = useState<ChatMessage | null>(null);
  const [failed, setFailed] = useState<Record<string, FailedSend[]>>({});
  const [notice, setNotice] = useState("");
  const viewer = { id: identity.employeeId, role: identity.employeeRole };

  // The store listener is subscribed once, so it reads the open conversation from a ref (CH-F1:
  // reading state there kept the first render's value and the thread never reloaded).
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

  useEffect(() => { if (identity.employeeId) refresh(); return onChatChanged(refresh); }, [identity.employeeId]);
  // Opening a conversation (click, link or browser back) loads it and marks it read.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (identity.employeeId) refresh(); setInfoOpen(false); }, [activeId]);

  const openConv = (id: string | null) => {
    const q = new URLSearchParams(searchParams.toString());
    if (id) q.set("c", id); else q.delete("c");
    const s = q.toString();
    // Opening pushes (phone Back returns to the list); switching between chats on desktop replaces.
    const url = s ? `${pathname}?${s}` : pathname;
    if (id && !activeId) router.push(url, { scroll: false }); else router.replace(url, { scroll: false });
  };

  const active = convs.find(c => c.id === activeId) ?? null;
  const list = visibleConversations(convs, me.id, query);
  const subtitle = !active ? "" : active.kind === "group"
    ? `${active.members.length} members`
    : (() => { const other = loadEmployees().find(e => e.id === active.members.find(m => m.id !== me.id)?.id); return other ? `${other.role} · ${other.department}` : ""; })();

  function handleSend(text: string, attachment?: ChatAttachment): boolean {
    if (!activeId) return false;
    const res = sendMessage(activeId, me, text, attachment);
    const convId = activeId;
    setFailed(f => ({ ...f, [convId]: res.ok ? [] : [...(f[convId] ?? []), { msg: res.message, error: sendFailureText(!!attachment) }] }));
    return res.ok;
  }

  function confirmDeleteMessage() {
    if (!deletingMsg || !activeId) return;
    setNotice(deleteMessage(activeId, deletingMsg.id, me.id) ? "Message deleted." : "The message could not be deleted. Try again.");
    setDeletingMsg(null);
  }

  function confirmLeave() {
    if (!leaving) return;
    if (leaveGroup(leaving.id, me.id)) { setInfoOpen(false); openConv(null); setNotice(`You left ${leaving.name}.`); }
    else setNotice("You could not leave the group. Try again.");
    setLeaving(null);
  }

  function startChat(other: ChatMember) {
    const conv = createDirectConversation(me, other);
    setNewChat(false);
    openConv(conv.id);
  }

  function createGroup(name: string, members: ChatMember[]) {
    const conv = createGroupConversation(name, members, me);
    setNewGroup(false);
    openConv(conv.id);
  }

  function saveGroup(name: string, members: ChatMember[]) {
    if (!editing) return;
    if (!updateGroupConversation(editing.id, name, groupMembersAfterEdit(editing, members, me), viewer)) {
      setNotice("Only the group's creator or a CEO / Owner can change it.");
    }
    setEditing(null);
  }

  function confirmDelete() {
    if (!deleting) return;
    if (!deleteConversation(deleting.id, viewer)) { setNotice("Only the group's creator or a CEO / Owner can delete it."); setDeleting(null); return; }
    if (deleting.id === activeId) { setInfoOpen(false); openConv(null); }
    setDeleting(null);
  }

  const actions = (
    <div className="flex gap-2">
      <Button className="whitespace-nowrap" onClick={() => setNewChat(true)}><UserPlus aria-hidden className="h-4 w-4" /> New chat</Button>
      {/* Icon only on phones so both fit beside the title; the name is still read out. */}
      {canCreateGroup && (
        <Button variant="outline" className="whitespace-nowrap px-3 sm:px-4" aria-label="New group" onClick={() => setNewGroup(true)}>
          <Users aria-hidden className="h-4 w-4" /><span aria-hidden className="hidden sm:inline">New group</span>
        </Button>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <p role="status" aria-live="polite" className="sr-only">{notice}</p>
      {/* On a phone with a thread open the header gives its height to the messages. */}
      <div className={cn(activeId && "sr-only lg:not-sr-only")}>
        <PageHeader className="mb-0" title="Chats" description="Messages with colleagues, kept in this browser only." actions={actions} />
      </div>
      <div className={cn("flex overflow-hidden rounded-lg border border-border bg-surface-card shadow-sm",
        activeId ? "h-[calc(100dvh-8.5rem)] lg:h-[calc(100dvh-14rem)]" : "h-[calc(100dvh-14rem)]", "min-h-[26rem]")}>
        <div className={cn("w-full shrink-0 border-r border-border lg:block lg:w-80 xl:w-96", activeId ? "hidden" : "block")}>
          <ConversationList loading={!loaded} conversations={list} hasAny={convs.length > 0} myId={me.id} activeId={activeId}
            query={query} onQuery={setQuery} onOpen={openConv} onNewChat={() => setNewChat(true)} />
        </div>
        <div className={cn("min-w-0 flex-1 lg:block", activeId ? "block" : "hidden")}>
          {active ? (
            <MessageThread conv={active} messages={messages} myId={me.id} subtitle={subtitle}
              onBack={() => openConv(null)} onInfo={() => setInfoOpen(true)} onDelete={() => setDeleting(active)} onSend={handleSend}
              failed={failed[active.id] ?? []}
              onDismissFailed={id => setFailed(f => ({ ...f, [active.id]: (f[active.id] ?? []).filter(x => x.msg.id !== id) }))}
              onDeleteMessage={setDeletingMsg}
              onCopied={ok => setNotice(ok ? "Copied." : "This browser did not allow copying. Select the text instead.")} />
          ) : activeId && loaded ? (
            <EmptyState className="h-full" icon={<MessageSquare className="h-8 w-8" aria-hidden />} title="Conversation not found"
              description="It may have been deleted, or you are not a member." action={<Button variant="outline" onClick={() => openConv(null)}>Back to conversations</Button>} />
          ) : (
            <EmptyState className="h-full" icon={<MessageSquare className="h-8 w-8" aria-hidden />} title="Choose a conversation"
              description="Pick one on the left, or start a new chat." />
          )}
        </div>
      </div>

      <NewChatDialog open={newChat} onOpenChange={setNewChat} onSelect={startChat} />
      <GroupDialog open={newGroup} onOpenChange={setNewGroup} onConfirm={createGroup} />
      <GroupDialog open={!!editing} onOpenChange={o => { if (!o) setEditing(null); }} onConfirm={saveGroup}
        initial={editing ? { name: editing.name, members: editing.members.filter(m => m.id !== me.id) } : undefined} />
      <GroupInfoSheet conv={active?.kind === "group" ? active : null} myId={me.id} open={infoOpen} onOpenChange={setInfoOpen}
        canManage={!!active && canManageGroup(active, viewer)} canLeave={!!active && canLeaveGroup(active, me.id)}
        onEdit={() => { setInfoOpen(false); setEditing(active); }} onDelete={() => { setInfoOpen(false); setDeleting(active); }}
        onLeave={() => { setInfoOpen(false); setLeaving(active); }} />
      <ConfirmDialog open={!!leaving} onOpenChange={o => { if (!o) setLeaving(null); }}
        title={leaving ? `Leave ${leaving.name}?` : ""}
        description="You stop getting its messages and it leaves your list. The group and its messages stay for the others; someone who manages it can add you back."
        confirmLabel="Leave group" onConfirm={confirmLeave} />
      <ConfirmDialog open={!!deletingMsg} onOpenChange={o => { if (!o) setDeletingMsg(null); }}
        title="Delete this message for everyone?"
        description="It is removed from this conversation for every member. This cannot be undone."
        confirmLabel="Delete message" onConfirm={confirmDeleteMessage} />
      <ConfirmDialog open={!!deleting} onOpenChange={o => { if (!o) setDeleting(null); }}
        title={deleting ? `Delete ${deleting.kind === "group" ? "the group" : "the chat with"} ${conversationName(deleting, me.id)}?` : ""}
        description={deleting?.kind === "group"
          ? "The group and all its messages are removed for every member. This cannot be undone."
          : "The conversation and all its messages are removed for both of you. This cannot be undone."}
        confirmLabel={deleting?.kind === "group" ? "Delete group" : "Delete conversation"} onConfirm={confirmDelete} />
    </div>
  );
}
