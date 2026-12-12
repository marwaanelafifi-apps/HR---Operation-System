"use client";

import { useEffect, useState } from "react";
import { Check, Search, Trash2, X } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { loadEmployees } from "@/lib/employees-store";
import type { ChatMember } from "@/lib/chat-store";
import { MiniAvatar } from "./shared";

// ── Create / Edit Group Modal ─────────────────────────────────────────────────
export function GroupModal({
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
export function NewDMModal({ onSelect, onClose }: { onSelect: (member: ChatMember) => void; onClose: () => void }) {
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
export function ConfirmDeleteModal({ label, onConfirm, onClose }: { label: string; onConfirm: () => void; onClose: () => void }) {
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
