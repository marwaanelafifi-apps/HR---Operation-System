"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  Check, CheckCheck, ChevronDown, Edit2, FileText, Hash, MessageSquare,
  Mic, MicOff, Paperclip, Pause, Play, Search, SmilePlus, Trash2, UserPlus, Users, X,
} from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { loadEmployees } from "@/lib/employees-store";
import { isFullAccessRole } from "@/lib/leads-store";
import { nameInitials, avatarBg } from "@/lib/format";
import {
  loadConversations, loadMessages, sendMessage, markConversationRead,
  createDirectConversation, createGroupConversation, updateGroupConversation,
  deleteConversation, getConversationUnread, convDisplayName,
  onChatChanged,
  type Conversation, type ChatMessage, type ChatMember, type ChatAttachment,
} from "@/lib/chat-store";

const MAX_ATTACH_BYTES = 2 * 1024 * 1024; // 2 MB

function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function fmtDur(s: number) { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }

function VoicePlayer({ src, light }: { src: string; light?: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);

  const toggle = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) { a.pause(); } else { a.play(); }
    setPlaying(!playing);
  }, [playing]);

  const pct = duration > 0 ? (current / duration) * 100 : 0;

  return (
    <div className={`mt-1 flex items-center gap-2 rounded-2xl px-3 py-2 ${light ? "bg-white/15" : "bg-slate-200/60 dark:bg-slate-700"}`}>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={e => setDuration(Math.round((e.target as HTMLAudioElement).duration))}
        onTimeUpdate={e => setCurrent(Math.round((e.target as HTMLAudioElement).currentTime))}
        onEnded={() => { setPlaying(false); setCurrent(0); if (audioRef.current) audioRef.current.currentTime = 0; }}
      />
      <button
        onClick={toggle}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
          light ? "bg-white/20 hover:bg-white/30 text-white" : "bg-brand-700 hover:bg-brand-800 text-white"
        }`}
      >
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 translate-x-0.5" />}
      </button>
      <div className="flex flex-1 flex-col gap-1 min-w-0">
        <div
          className={`h-1.5 w-full rounded-full overflow-hidden ${light ? "bg-white/20" : "bg-slate-300 dark:bg-slate-600"}`}
          onClick={e => {
            const a = audioRef.current;
            if (!a || !duration) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            a.currentTime = ratio * duration;
          }}
          style={{ cursor: "pointer" }}
        >
          <div className={`h-full rounded-full transition-all ${light ? "bg-white/80" : "bg-brand-700 dark:bg-brand-300"}`} style={{ width: `${pct}%` }} />
        </div>
        <span className={`text-[10px] tabular-nums ${light ? "text-white/60" : "text-slate-400"}`}>
          {playing || current > 0 ? fmtDur(current) : fmtDur(duration)}
        </span>
      </div>
      <Mic className={`h-3.5 w-3.5 shrink-0 ${light ? "text-white/60" : "text-slate-400 dark:text-slate-500"}`} />
    </div>
  );
}

function AttachmentBubble({ att, light }: { att: ChatAttachment; light?: boolean }) {
  if (att.type.startsWith("audio/")) {
    return <VoicePlayer src={att.data} light={light} />;
  }
  if (att.type.startsWith("image/")) {
    return (
      <a href={att.data} download={att.name} target="_blank" rel="noreferrer" className="mt-1 block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={att.data} alt={att.name} className="max-w-[220px] rounded-xl object-cover" />
      </a>
    );
  }
  return (
    <a href={att.data} download={att.name}
      className={`mt-1 flex items-center gap-2 rounded-xl px-3 py-2 transition ${light ? "bg-white/15 hover:bg-white/25" : "bg-slate-200/70 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600"}`}>
      <FileText className={`h-5 w-5 shrink-0 ${light ? "text-white" : "text-brand-700 dark:text-brand-300"}`} />
      <div className="min-w-0">
        <p className={`truncate text-xs font-semibold ${light ? "text-white" : "text-slate-800 dark:text-slate-100"}`}>{att.name}</p>
        <p className={`text-[10px] ${light ? "text-white/60" : "text-slate-400"}`}>{fmtBytes(att.size)}</p>
      </div>
    </a>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
  const diff = Math.floor((now.getTime() - d.getTime()) / 86400000);
  if (diff === 1) return "Yesterday";
  if (diff < 7) return d.toLocaleDateString("en", { weekday: "short" });
  return d.toLocaleDateString("en", { month: "short", day: "numeric" });
}

function fmtFull(iso: string) {
  return new Date(iso).toLocaleString("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// ── Avatar ────────────────────────────────────────────────────────────────────
function MiniAvatar({ name, size = "sm" }: { name: string; size?: "xs" | "sm" | "md" }) {
  const sz = size === "xs" ? "h-6 w-6 text-[9px]" : size === "sm" ? "h-8 w-8 text-xs" : "h-10 w-10 text-sm";
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold ${sz} ${avatarBg(name)}`}>
      {nameInitials(name)}
    </span>
  );
}

// ── Group icon ────────────────────────────────────────────────────────────────
function GroupAvatar({ size = "sm" }: { size?: "sm" | "md" }) {
  const sz = size === "sm" ? "h-8 w-8" : "h-10 w-10";
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-brand-700/10 text-brand-700 dark:bg-brand-300/10 dark:text-brand-300 ${sz}`}>
      <Hash className="h-4 w-4" />
    </span>
  );
}

// ── Create / Edit Group Modal ─────────────────────────────────────────────────
function GroupModal({
  initial,
  onConfirm,
  onClose,
}: {
  initial?: { name: string; members: ChatMember[] };
  onConfirm: (name: string, members: ChatMember[]) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [selected, setSelected] = useState<ChatMember[]>(initial?.members ?? []);
  const [search, setSearch] = useState("");
  const identity = useIdentity();
  const employees = loadEmployees().filter(e => e.id !== identity.employeeId && e.status === "Active");
  const filtered = employees.filter(e => e.name.toLowerCase().includes(search.toLowerCase()));

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  function toggle(e: typeof employees[0]) {
    setSelected(s => s.some(m => m.id === e.id) ? s.filter(m => m.id !== e.id) : [...s, { id: e.id, name: e.name }]);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-brand-100 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-brand-100 dark:border-slate-700 px-5 py-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{initial ? "Edit Group" : "New Group"}</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Group name</label>
            <input
              autoFocus value={name} onChange={e => setName(e.target.value)}
              placeholder="e.g. Sales Team, Marketing Crew…"
              className="w-full rounded-xl border border-brand-100 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-700 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Add members ({selected.length} selected)</label>
            <div className="relative mb-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employees…"
                className="w-full rounded-xl border border-brand-100 bg-white pl-8 pr-3 py-2 text-sm placeholder:text-slate-400 focus:border-brand-700 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
            </div>
            <div className="max-h-52 overflow-y-auto space-y-1 rounded-xl border border-brand-100 dark:border-slate-700 p-1">
              {filtered.map(e => {
                const sel = selected.some(m => m.id === e.id);
                return (
                  <button key={e.id} onClick={() => toggle(e)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition ${sel ? "bg-brand-700/8 dark:bg-brand-300/8" : "hover:bg-slate-50 dark:hover:bg-slate-800"}`}>
                    <MiniAvatar name={e.name} size="xs" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{e.name}</p>
                      <p className="text-[10px] text-slate-400 truncate">{e.role}</p>
                    </div>
                    {sel && <Check className="h-3.5 w-3.5 text-brand-700 dark:text-brand-300 shrink-0" />}
                  </button>
                );
              })}
              {filtered.length === 0 && <p className="py-4 text-center text-xs text-slate-400">No employees found</p>}
            </div>
          </div>
        </div>
        <div className="flex gap-2 border-t border-brand-100 dark:border-slate-700 px-5 py-4">
          <button onClick={onClose} className="flex-1 rounded-xl border border-brand-100 dark:border-slate-700 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">Cancel</button>
          <button
            disabled={!name.trim() || selected.length === 0}
            onClick={() => { if (name.trim() && selected.length > 0) onConfirm(name.trim(), selected); }}
            className="flex-1 rounded-xl bg-brand-700 py-2 text-sm font-semibold text-white hover:bg-brand-800 transition disabled:opacity-40">
            {initial ? "Save changes" : "Create group"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── New DM Modal ──────────────────────────────────────────────────────────────
function NewDMModal({ onSelect, onClose }: { onSelect: (member: ChatMember) => void; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const identity = useIdentity();
  const employees = loadEmployees().filter(e => e.id !== identity.employeeId && e.status === "Active");
  const filtered = employees.filter(e => e.name.toLowerCase().includes(search.toLowerCase()));

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl border border-brand-100 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-brand-100 dark:border-slate-700 px-5 py-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">New Direct Message</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input autoFocus value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employees…"
              className="w-full rounded-xl border border-brand-100 bg-white pl-8 pr-3 py-2 text-sm placeholder:text-slate-400 focus:border-brand-700 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <div className="max-h-72 overflow-y-auto space-y-0.5">
            {filtered.map(e => (
              <button key={e.id} onClick={() => onSelect({ id: e.id, name: e.name })}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                <MiniAvatar name={e.name} />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{e.name}</p>
                  <p className="text-xs text-slate-400 truncate">{e.role}</p>
                </div>
              </button>
            ))}
            {filtered.length === 0 && <p className="py-6 text-center text-xs text-slate-400">No employees found</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Confirm Delete ────────────────────────────────────────────────────────────
function ConfirmDeleteModal({ label, onConfirm, onClose }: { label: string; onConfirm: () => void; onClose: () => void }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl border border-brand-100 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="mb-1 flex items-center gap-2 text-rose-600"><Trash2 className="h-4 w-4" /><h3 className="font-bold">Delete conversation?</h3></div>
        <p className="mt-2 text-sm text-slate-500">&ldquo;{label}&rdquo; and all its messages will be permanently removed.</p>
        <div className="mt-5 flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl border border-brand-100 dark:border-slate-700 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition">Cancel</button>
          <button onClick={onConfirm} className="flex-1 rounded-xl bg-rose-600 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition">Delete</button>
        </div>
      </div>
    </div>
  );
}

// ── Main workspace ────────────────────────────────────────────────────────────
export function ChatWorkspace() {
  const identity = useIdentity();
  const me: ChatMember = { id: identity.employeeId, name: identity.employeeName };
  const canCreateGroup = isFullAccessRole(identity.employeeRole);

  const [convs, setConvs] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [pendingAttach, setPendingAttach] = useState<ChatAttachment | null>(null);
  const [attachErr, setAttachErr] = useState("");
  const [showEmoji, setShowEmoji] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const recDurRef = useRef(0); // tracks elapsed seconds for onstop closure
  const [search, setSearch] = useState("");
  const [showNewDM, setShowNewDM] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [editGroup, setEditGroup] = useState<Conversation | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showMembers, setShowMembers] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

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

  function handleSend() {
    if ((!draft.trim() && !pendingAttach) || !activeId) return;
    sendMessage(activeId, me, draft, pendingAttach ?? undefined);
    setDraft("");
    setPendingAttach(null);
    setAttachErr("");
    inputRef.current?.focus();
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_ATTACH_BYTES) { setAttachErr(`File too large (max 2 MB). This file is ${fmtBytes(file.size)}.`); return; }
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
          setPendingAttach({ name: `Voice note (${fmtDur(recDurRef.current)})`, type: blob.type, size: blob.size, data: reader.result as string });
        };
        reader.readAsDataURL(blob);
      };
      mr.start();
      mediaRecRef.current = mr;
      setRecording(true);
      setRecSeconds(0);
      recDurRef.current = 0;
      recTimerRef.current = window.setInterval(() => {
        recDurRef.current += 1;
        setRecSeconds(s => s + 1);
      }, 1000);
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
    recDurRef.current = 0;
    setRecording(false);
    setRecSeconds(0);
  }

  function handleKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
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

      {/* Input — Teams / Google Chat style */}
      <div className="border-t border-brand-100 dark:border-slate-700 bg-white dark:bg-slate-900">
        {/* Pending attachment chip */}
        {pendingAttach && !recording && (
          <div className="flex items-center gap-2 border-b border-brand-100 dark:border-slate-700 px-4 py-2">
            {pendingAttach.type.startsWith("audio/")
              ? <Mic className="h-4 w-4 shrink-0 text-brand-700 dark:text-brand-300" />
              : pendingAttach.type.startsWith("image/")
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={pendingAttach.data} alt={pendingAttach.name} className="h-9 w-9 rounded-lg object-cover shrink-0" />
                : <FileText className="h-4 w-4 shrink-0 text-brand-700 dark:text-brand-300" />
            }
            <div className="flex-1 min-w-0">
              <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">{pendingAttach.name}</p>
              <p className="text-[10px] text-slate-400">{fmtBytes(pendingAttach.size)}</p>
            </div>
            <button onClick={() => setPendingAttach(null)} className="rounded-lg p-1 text-slate-400 hover:text-rose-500 transition"><X className="h-4 w-4" /></button>
          </div>
        )}
        {attachErr && <p className="text-xs text-rose-500 px-4 pt-1.5">{attachErr}</p>}
        {/* Emoji picker */}
        {showEmoji && !recording && (
          <div className="border-b border-brand-100 dark:border-slate-700 px-3 py-2 flex flex-wrap gap-0.5 max-h-28 overflow-y-auto">
            {["😀","😂","😊","🥰","😎","🤔","😅","😭","🤗","🤩","🫡","😤","😮","🤣","😇","🥳","👍","👎","👋","🙌","👏","💪","🤝","❤️","🔥","✅","⚠️","🎯","💡","📎","🗂️","📊","✏️","🚀","🎉","💬","📧","⏰","🔔","💰"].map(em => (
              <button key={em} onClick={() => { setDraft(d => d + em); setShowEmoji(false); inputRef.current?.focus(); }}
                className="rounded p-1 text-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition leading-none">{em}</button>
            ))}
          </div>
        )}
        {/* Text input row — textarea + Send on same line */}
        <div className="flex items-end gap-2 px-3 py-2">
          {recording ? (
            <div className="flex flex-1 items-center gap-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 px-4 py-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
              <span className="flex-1 font-semibold text-rose-600 dark:text-rose-400">Recording… {fmtDur(recSeconds)}</span>
              <button onClick={cancelRecording} className="rounded-lg p-1 text-slate-400 hover:text-rose-500 transition" title="Cancel"><MicOff className="h-4 w-4" /></button>
            </div>
          ) : (
            <textarea
              ref={inputRef}
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={handleKey}
              placeholder={`Message ${convDisplayName(activeConv, me.id)}…`}
              rows={1}
              className="flex-1 resize-none bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white max-h-36 overflow-y-auto py-2"
              onInput={e => { const t = e.currentTarget; t.style.height = "auto"; t.style.height = `${Math.min(t.scrollHeight, 144)}px`; }}
            />
          )}
          {recording ? (
            <button onClick={stopRecording}
              className="shrink-0 flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 transition">
              <Check className="h-4 w-4" /> Done
            </button>
          ) : (
            <button onClick={handleSend} disabled={!draft.trim() && !pendingAttach}
              className="shrink-0 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 transition disabled:opacity-30">
              Send
            </button>
          )}
        </div>
        {/* Toolbar row */}
        <div className="flex items-center gap-1 border-t border-brand-100/60 dark:border-slate-700/60 px-3 py-1.5">
          <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChange} />
          <button onClick={() => setShowEmoji(v => !v)} title="Emoji"
            className={`rounded-lg p-1.5 transition ${showEmoji ? "bg-brand-700/10 text-brand-700 dark:text-brand-300" : "text-slate-400 hover:text-brand-700 dark:hover:text-brand-300 hover:bg-slate-100 dark:hover:bg-slate-800"}`}>
            <SmilePlus className="h-4 w-4" />
          </button>
          <button onClick={() => fileInputRef.current?.click()} title="Attach file"
            className="rounded-lg p-1.5 text-slate-400 hover:text-brand-700 dark:hover:text-brand-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
            <Paperclip className="h-4 w-4" />
          </button>
          <button onClick={recording ? stopRecording : startRecording} title={recording ? "Stop recording" : "Voice note"}
            className={`rounded-lg p-1.5 transition ${recording ? "text-rose-500 bg-rose-50 dark:bg-rose-900/20" : "text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800"}`}>
            <Mic className="h-4 w-4" />
          </button>
        </div>
      </div>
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
