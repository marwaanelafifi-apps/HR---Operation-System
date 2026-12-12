"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, FileText, MessageSquare, Mic, MicOff, Paperclip, SmilePlus, Users, X } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { loadEmployees } from "@/lib/employees-store";
import {
  onChatChanged,
  loadConversations, loadMessages, sendMessage, markConversationRead,
  createDirectConversation, getConversationUnread, convDisplayName,
  type Conversation, type ChatMessage, type ChatMember, type ChatAttachment,
} from "@/lib/chat-store";
import { sendFailureText } from "@/lib/chat-view";
import { nameInitials, avatarBg } from "@/lib/format";
import { CHAT_LAUNCHER_ATTR } from "./chat-launcher";

// ── Chats panel ───────────────────────────────────────────────────────────────
// Opened by the top bar's Chats button (./chat-launcher.tsx); positioned by ./floating-dock.tsx.
export function FloatingChat({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const pathname = usePathname();
  const identity = useIdentity();
  const me: ChatMember = { id: identity.employeeId, name: identity.employeeName };
  const router = useRouter();

  const [convs, setConvs] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [pendingAttach, setPendingAttach] = useState<ChatAttachment | null>(null);
  const [attachErr, setAttachErr] = useState("");
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showNewDM, setShowNewDM] = useState(false);
  const [dmSearch, setDmSearch] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const activeIdRef = useRef<string | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);

  const setOpen = onOpenChange;
  // Each opening starts on the conversation list.
  useEffect(() => { if (open) { setActiveId(null); setShowNewDM(false); } }, [open]);
  /** Closing from the keyboard gives focus back to the top bar button. */
  const closeToLauncher = () => {
    setOpen(false);
    document.querySelector<HTMLElement>(`[${CHAT_LAUNCHER_ATTR}]`)?.focus();
  };

  // Keep ref in sync so the event-driven refresh always reads the latest activeId
  useEffect(() => { activeIdRef.current = activeId; }, [activeId]);

  function refresh() {
    const all = loadConversations().filter(c => c.members.some(m => m.id === me.id));
    all.sort((a, b) => (b.lastMessageAt ?? b.createdAt).localeCompare(a.lastMessageAt ?? a.createdAt));
    setConvs(all);
    const cur = activeIdRef.current;
    if (cur) setMessages(loadMessages(cur));
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { refresh(); }, [identity.employeeId]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onChatChanged(refresh), [identity.employeeId]);

  useEffect(() => {
    if (!activeId) return;
    const msgs = loadMessages(activeId);
    setMessages(msgs);
    markConversationRead(activeId, me.id);
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "instant" }), 30);
  }, [activeId, me.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    function handler(e: MouseEvent) {
      const target = e.target as Element;
      // The launcher toggles the panel itself.
      if (target.closest?.(`[${CHAT_LAUNCHER_ATTR}]`)) return;
      if (panelRef.current && !panelRef.current.contains(target)) setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open, setOpen]);

  // Escape closes panel
  useEffect(() => {
    if (!open) return;
    function handler(e: KeyboardEvent) {
      if (e.key === "Escape") { if (activeId) setActiveId(null); else closeToLauncher(); }
    }
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, activeId]); // eslint-disable-line react-hooks/exhaustive-deps -- closeToLauncher only reads setOpen

  const activeConv = convs.find(c => c.id === activeId) ?? null;

  function handleSend() {
    if ((!draft.trim() && !pendingAttach) || !activeId) return;
    // A message the browser could not save keeps the draft and says so (Phase 7 A5).
    if (!sendMessage(activeId, me, draft, pendingAttach ?? undefined).ok) { setAttachErr(sendFailureText(!!pendingAttach)); return; }
    setDraft("");
    setPendingAttach(null);
    setAttachErr("");
    setMessages(loadMessages(activeId));
    inputRef.current?.focus();
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setAttachErr(`File too large (max 2 MB)`);
      return;
    }
    setAttachErr("");
    const reader = new FileReader();
    reader.onload = () => setPendingAttach({ name: file.name, type: file.type, size: file.size, data: reader.result as string });
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mr.ondataavailable = e => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      mr.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mr.mimeType || "audio/webm" });
        const reader = new FileReader();
        reader.onload = () => {
          const dur = recSeconds;
          const fmtD = (s: number) => `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;
          setPendingAttach({ name: `Voice note (${fmtD(dur)})`, type: blob.type, size: blob.size, data: reader.result as string });
        };
        reader.readAsDataURL(blob);
      };
      mr.start();
      mediaRecRef.current = mr;
      setRecording(true);
      setRecSeconds(0);
      recTimerRef.current = window.setInterval(() => setRecSeconds(s => s + 1), 1000);
    } catch { setAttachErr("Microphone access denied."); }
  }

  function stopRecording() {
    if (!mediaRecRef.current || !recording) return;
    if (recTimerRef.current) { window.clearInterval(recTimerRef.current); recTimerRef.current = null; }
    mediaRecRef.current.stop();
    setRecording(false);
  }

  function cancelRecording() {
    if (!mediaRecRef.current || !recording) return;
    if (recTimerRef.current) { window.clearInterval(recTimerRef.current); recTimerRef.current = null; }
    mediaRecRef.current.ondataavailable = null;
    mediaRecRef.current.onstop = null;
    mediaRecRef.current.stop();
    audioChunksRef.current = [];
    setRecording(false);
    setRecSeconds(0);
  }

  function handleKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  }

  function openConv(id: string) {
    setActiveId(id);
    setShowNewDM(false);
  }

  const allEmployees = loadEmployees().filter(e => e.id !== me.id && e.status === "Active");
  const filteredEmployees = allEmployees.filter(e => e.name.toLowerCase().includes(dmSearch.toLowerCase()));

  function startDM(emp: { id: string; name: string }) {
    const conv = createDirectConversation(me, { id: emp.id, name: emp.name });
    setShowNewDM(false);
    setDmSearch("");
    openConv(conv.id);
  }

  function fmtShort(iso: string) {
    const d = new Date(iso);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
    return d.toLocaleDateString("en", { month: "short", day: "numeric" });
  }

  if (pathname === "/chat") return null;

  return (
    <div ref={panelRef}>
      {/* Panel */}
      {open && (
        <div role="dialog" aria-label="Chats" className="flex h-[min(480px,calc(100dvh-11rem))] w-[min(360px,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border bg-surface-card shadow-lg">

          {/* Panel header */}
          <div className="flex items-center gap-2 border-b border-brand-100 dark:border-slate-700 bg-brand-700 px-4 py-3">
            {activeConv ? (
              <>
                <button onClick={() => setActiveId(null)} aria-label="Back to conversations" className="rounded-lg p-1 text-white/70 hover:text-white hover:bg-white/10 transition">
                  <ChevronDown className="h-4 w-4 rotate-90" />
                </button>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white truncate">{convDisplayName(activeConv, me.id)}</p>
                  <p className="text-[10px] text-white/60">{activeConv.kind === "group" ? `${activeConv.members.length} members` : "Direct message"}</p>
                </div>
                {/* Same conversation on the full Chats page (it reads ?c=). */}
                <button onClick={() => { setOpen(false); router.push(`/chat?c=${encodeURIComponent(activeConv.id)}`); }}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-white/80 hover:bg-white/10 hover:text-white transition">
                  Open in Chats
                </button>
              </>
            ) : showNewDM ? (
              <>
                <button onClick={() => setShowNewDM(false)} aria-label="Back to conversations" className="rounded-lg p-1 text-white/70 hover:text-white hover:bg-white/10 transition">
                  <ChevronDown className="h-4 w-4 rotate-90" />
                </button>
                <p className="flex-1 text-sm font-bold text-white">New Message</p>
              </>
            ) : (
              <>
                <MessageSquare className="h-4 w-4 text-white/70" />
                <p className="flex-1 text-sm font-bold text-white">Chats</p>
                <button onClick={() => setShowNewDM(true)} title="New message" aria-label="New message"
                  className="rounded-lg p-1 text-white/70 hover:text-white hover:bg-white/10 transition">
                  <Users className="h-4 w-4" />
                </button>
              </>
            )}
            <button onClick={closeToLauncher}
              aria-label="Close chats"
              className="rounded-lg p-1 text-white/70 hover:text-white hover:bg-white/10 transition ml-1">
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* New DM search */}
          {!activeConv && showNewDM && (
            <div className="flex flex-col flex-1 overflow-hidden">
              <div className="p-3 border-b border-brand-100 dark:border-slate-700">
                <input autoFocus value={dmSearch} onChange={e => setDmSearch(e.target.value)}
                  placeholder="Search employees…"
                  className="w-full rounded-xl border border-brand-100 bg-slate-50 px-3 py-2 text-sm placeholder:text-slate-400 focus:border-brand-700 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </div>
              <div className="flex-1 overflow-y-auto">
                {filteredEmployees.map(e => (
                  <button key={e.id} onClick={() => startDM(e)}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                    <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarBg(e.name)}`}>
                      {nameInitials(e.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{e.name}</p>
                      <p className="text-[10px] text-slate-400 truncate">{e.role}</p>
                    </div>
                  </button>
                ))}
                {filteredEmployees.length === 0 && <p className="py-8 text-center text-xs text-slate-400">No employees found</p>}
              </div>
            </div>
          )}

          {/* Conversation list */}
          {!activeConv && !showNewDM && (
            <div className="flex-1 overflow-y-auto">
              {convs.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 h-full text-center px-6">
                  <MessageSquare className="h-7 w-7 text-slate-200 dark:text-slate-700" />
                  <p className="text-xs text-slate-400">No conversations yet.<br />Start a chat or open the full <button onClick={() => { setOpen(false); router.push("/chat"); }} className="text-brand-700 dark:text-brand-300 font-semibold hover:underline">Chats page</button>.</p>
                </div>
              ) : (
                convs.map(c => {
                  const name = convDisplayName(c, me.id);
                  const unreadCount = getConversationUnread(c.id, me.id);
                  return (
                    <button key={c.id} onClick={() => openConv(c.id)}
                      className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition border-b border-brand-100/50 dark:border-slate-800/50 last:border-0">
                      {c.kind === "direct"
                        ? <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarBg(name)}`}>{nameInitials(name)}</span>
                        : <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-700/10 text-brand-700 dark:bg-brand-300/10 dark:text-brand-300"><MessageSquare className="h-3.5 w-3.5" /></span>
                      }
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between">
                          <p className={`truncate text-sm ${unreadCount > 0 ? "font-bold text-slate-900 dark:text-white" : "font-medium text-slate-700 dark:text-slate-200"}`}>{name}</p>
                          {c.lastMessageAt && <span className="shrink-0 text-[10px] text-slate-400 ml-1">{fmtShort(c.lastMessageAt)}</span>}
                        </div>
                        <p className={`truncate text-xs mt-0.5 ${unreadCount > 0 ? "font-semibold text-slate-700 dark:text-slate-200" : "text-slate-400"}`}>
                          {c.lastMessageText
                            ? (c.lastMessageSenderId === me.id ? `You: ${c.lastMessageText}` : c.lastMessageText)
                            : <span className="italic">No messages yet</span>}
                        </p>
                      </div>
                      {unreadCount > 0 && (
                        <span className="shrink-0 rounded-full bg-brand-700 text-white text-[10px] font-bold px-1.5 py-0.5 min-w-[18px] text-center">
                          {unreadCount > 9 ? "9+" : unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          )}

          {/* Active chat */}
          {activeConv && (
            <>
              <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
                {messages.length === 0 && (
                  <div className="flex flex-col items-center justify-center h-full gap-2 text-center">
                    <p className="text-xs text-slate-400">No messages yet. Say hello!</p>
                  </div>
                )}
                {messages.map((msg, i) => {
                  const isMe = msg.senderId === me.id;
                  const prev = messages[i - 1];
                  const grouped = prev && prev.senderId === msg.senderId &&
                    new Date(msg.sentAt).getTime() - new Date(prev.sentAt).getTime() < 300000;
                  return (
                    <div key={msg.id} className={`flex ${isMe ? "justify-end" : "justify-start"} ${grouped ? "mt-0.5" : "mt-2"}`}>
                      {!isMe && !grouped && (
                        <span className={`mr-1.5 mt-auto inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${avatarBg(msg.senderName)}`}>
                          {nameInitials(msg.senderName)}
                        </span>
                      )}
                      {!isMe && grouped && <span className="mr-1.5 w-6 shrink-0" />}
                      <div className={`max-w-[75%] flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                        {!isMe && !grouped && <span className="mb-0.5 text-[10px] font-semibold text-slate-400 ml-0.5">{msg.senderName}</span>}
                        <div className={`rounded-2xl px-3 py-1.5 text-sm leading-relaxed ${isMe ? "rounded-tr-sm bg-brand-700 text-white" : "rounded-tl-sm bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white"}`}>
                          {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
                          {msg.attachment && (
                            msg.attachment.type.startsWith("image/")
                              // eslint-disable-next-line @next/next/no-img-element
                              ? <a href={msg.attachment.data} download={msg.attachment.name} target="_blank" rel="noreferrer" className="mt-1 block"><img src={msg.attachment.data} alt={msg.attachment.name} className="max-w-[180px] rounded-xl" /></a>
                              : <a href={msg.attachment.data} download={msg.attachment.name} className={`mt-1 flex items-center gap-2 rounded-xl px-2.5 py-1.5 transition ${isMe ? "bg-white/15 hover:bg-white/25" : "bg-slate-200/70 dark:bg-slate-700 hover:bg-slate-200"}`}>
                                  <FileText className={`h-4 w-4 shrink-0 ${isMe ? "text-white" : "text-brand-700 dark:text-brand-300"}`} />
                                  <div className="min-w-0"><p className={`truncate text-xs font-semibold ${isMe ? "text-white" : "text-slate-800 dark:text-slate-100"}`}>{msg.attachment.name}</p></div>
                                </a>
                          )}
                          <p className={`text-[10px] mt-0.5 ${isMe ? "text-white/50 text-right" : "text-slate-400"}`}>
                            {new Date(msg.sentAt).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" })}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>
              {/* Input — Teams style */}
              <div className="border-t border-brand-100 dark:border-slate-700 bg-white dark:bg-slate-900">
                {/* Pending attachment */}
                {pendingAttach && !recording && (
                  <div className="flex items-center gap-2 border-b border-brand-100 dark:border-slate-700 px-3 py-2">
                    {pendingAttach.type.startsWith("audio/")
                      ? <Mic className="h-4 w-4 shrink-0 text-brand-700 dark:text-brand-300" />
                      : pendingAttach.type.startsWith("image/")
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={pendingAttach.data} alt={pendingAttach.name} className="h-7 w-7 rounded-lg object-cover shrink-0" />
                        : <FileText className="h-4 w-4 shrink-0 text-brand-700 dark:text-brand-300" />
                    }
                    <p className="flex-1 truncate text-xs font-medium text-slate-700 dark:text-slate-200">{pendingAttach.name}</p>
                    <button onClick={() => setPendingAttach(null)} aria-label="Remove attachment" className="text-slate-400 hover:text-rose-500"><X className="h-3.5 w-3.5" /></button>
                  </div>
                )}
                {attachErr && <p className="text-[10px] text-rose-500 px-3 pt-1">{attachErr}</p>}
                {/* Emoji picker mini */}
                {showEmoji && !recording && (
                  <div className="border-b border-brand-100 dark:border-slate-700 px-2 py-2 flex flex-wrap gap-0.5 max-h-24 overflow-y-auto">
                    {["😀","😂","😊","🥰","😎","🤔","😅","😭","🤗","🤩","👍","👎","👋","🙌","👏","❤️","🔥","✅","⚠️","🎯","💡","📎","🗂️","📊","✏️","🚀","🎉","💬","📧","⏰","🔔","💪","🤝","😤","😮","🤣","😇","🥳","😬","🫡"].map(e => (
                      <button key={e} onClick={() => { setDraft(d => d + e); setShowEmoji(false); inputRef.current?.focus(); }}
                        className="rounded p-1 text-base hover:bg-slate-100 dark:hover:bg-slate-800 transition leading-none">
                        {e}
                      </button>
                    ))}
                  </div>
                )}
                {/* Text area */}
                {recording ? (
                  <div className="flex items-center gap-2 px-3 py-2.5">
                    <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
                    <span className="flex-1 text-sm font-semibold text-rose-500">
                      {String(Math.floor(recSeconds/60)).padStart(2,"0")}:{String(recSeconds%60).padStart(2,"0")}
                    </span>
                    <button onClick={cancelRecording} className="rounded-lg p-1 text-slate-400 hover:text-rose-500 transition" title="Cancel" aria-label="Cancel recording"><MicOff className="h-4 w-4" /></button>
                    <button onClick={stopRecording} className="flex items-center gap-1 rounded-xl bg-brand-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-800 transition"><Check className="h-3 w-3" /> Done</button>
                  </div>
                ) : (
                  <textarea ref={inputRef} value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={handleKey}
                    placeholder={`Message ${convDisplayName(activeConv, me.id)}…`}
                    rows={1}
                    className="w-full resize-none bg-transparent px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white max-h-20 overflow-y-auto"
                    onInput={e => { const t = e.currentTarget; t.style.height = "auto"; t.style.height = `${Math.min(t.scrollHeight, 80)}px`; }}
                  />
                )}
                {/* Toolbar */}
                <div className="flex items-center gap-0.5 border-t border-brand-100/60 dark:border-slate-700/60 px-2 py-1.5">
                  <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChange} />
                  <button onClick={() => { setShowEmoji(v => !v); }} title="Emoji" aria-label="Emoji" className={`rounded-lg p-1.5 transition ${showEmoji ? "bg-brand-700/10 text-brand-700 dark:text-brand-300" : "text-slate-400 hover:text-brand-700 dark:hover:text-brand-300"}`}><SmilePlus className="h-4 w-4" /></button>
                  <button onClick={() => fileInputRef.current?.click()} title="Attach" aria-label="Attach a file" className="rounded-lg p-1.5 text-slate-400 hover:text-brand-700 dark:hover:text-brand-300 transition"><Paperclip className="h-4 w-4" /></button>
                  <button onClick={recording ? stopRecording : startRecording} title={recording ? "Stop recording" : "Voice note"} aria-label={recording ? "Stop recording" : "Record a voice note"}
                    className={`rounded-lg p-1.5 transition ${recording ? "text-rose-500" : "text-slate-400 hover:text-rose-500"}`}>
                    <Mic className="h-4 w-4" />
                  </button>
                  <div className="flex-1" />
                  <button onClick={handleSend} disabled={!draft.trim() && !pendingAttach && !recording}
                    className="flex items-center gap-1.5 rounded-xl bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 transition disabled:opacity-30">
                    Send <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Footer link to full page */}
          {!activeConv && !showNewDM && (
            <div className="border-t border-brand-100 dark:border-slate-700 px-4 py-2 text-center">
              <button onClick={() => { setOpen(false); router.push("/chat"); }}
                className="text-xs font-semibold text-brand-700 dark:text-brand-300 hover:underline">
                Open full Chats page →
              </button>
            </div>
          )}
        </div>
      )}

    </div>
  );
}
