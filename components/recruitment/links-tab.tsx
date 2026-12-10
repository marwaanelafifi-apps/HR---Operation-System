"use client";

import { useState } from "react";
import { Check, Copy, Link2, Pencil, Plus, Trash2, X, CheckCircle2, XCircle } from "lucide-react";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { friendlyDate, todayISO } from "@/lib/format";
import { loadApplications, createLink, updateLink, deactivateLink, reactivateLink, deleteLink } from "@/lib/job-applications-store";
import type { ApplicationLink } from "@/lib/job-applications-store";
import { InlineConfirm } from "@/components/ui/inline-confirm";

// ── Links management ─────────────────────────────────────────────────────────

export function LinksTab({ links, employeeId, employeeName, onReload }: {
  links: ApplicationLink[];
  employeeId: string;
  employeeName: string;
  onReload: () => void;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [confirmDeleteToken, setConfirmDeleteToken] = useState<string | null>(null);
  const [editingLink, setEditingLink] = useState<ApplicationLink | null>(null);
  const [title, setTitle] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [maxSub, setMaxSub] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  // Edit link
  const [editTitle, setEditTitle] = useState("");
  const [editExpiryDate, setEditExpiryDate] = useState("");
  const [editMaxSub, setEditMaxSub] = useState("");

  function openEdit(link: ApplicationLink) {
    setEditingLink(link);
    setEditTitle(link.jobTitle);
    setEditExpiryDate(link.expiresAt ? link.expiresAt.slice(0, 10) : "");
    setEditMaxSub(link.maxSubmissions?.toString() ?? "");
  }

  function handleSaveEdit() {
    if (!editingLink || !editTitle.trim()) return;
    const expiresAt = editExpiryDate ? new Date(editExpiryDate + "T23:59:59").toISOString() : null;
    const max = editMaxSub ? parseInt(editMaxSub) : null;
    updateLink(editingLink.token, {
      jobTitle: editTitle.trim(),
      expiresAt,
      maxSubmissions: max && max > 0 ? max : null,
    });
    setEditingLink(null);
    onReload();
  }

  function handleCreate() {
    if (!title.trim()) return;
    const expiresAt = expiryDate ? new Date(expiryDate + "T23:59:59").toISOString() : null;
    const max = maxSub ? parseInt(maxSub) : null;
    createLink(title.trim(), employeeId, employeeName, expiresAt, max && max > 0 ? max : null);
    setTitle("");
    setExpiryDate("");
    setMaxSub("");
    setShowCreate(false);
    onReload();
  }

  function copyLink(token: string) {
    const url = `${window.location.origin}/apply/${token}`;
    navigator.clipboard.writeText(url);
    setCopied(token);
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">Create shareable links for job applicants.</p>
        <button onClick={() => setShowCreate(true)} className="flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800">
          <Plus className="h-3.5 w-3.5" /> New Link
        </button>
      </div>

      {/* Create modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Create Application Link</h3>
              <button onClick={() => setShowCreate(false)} className="rounded-lg p-1 hover:bg-slate-100"><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Job Title *</label>
                <input className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Sales Broker" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Expires On <span className="text-slate-400 font-normal">(leave blank = never)</span></label>
                <input type="date" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={expiryDate} onChange={e => setExpiryDate(e.target.value)} min={todayISO()} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Max Submissions</label>
                <input type="number" min={1} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={maxSub} onChange={e => setMaxSub(e.target.value)} placeholder="Unlimited" />
              </div>
              <button onClick={handleCreate} disabled={!title.trim()} className="w-full rounded-xl bg-brand-700 py-2.5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50">
                Create Link
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit modal */}
      {editingLink && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Edit Application Link</h3>
              <button onClick={() => setEditingLink(null)} className="rounded-lg p-1 hover:bg-slate-100"><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Job Title *</label>
                <input className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={editTitle} onChange={e => setEditTitle(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Expires On <span className="text-slate-400 font-normal">(leave blank = never)</span></label>
                <input type="date" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={editExpiryDate} onChange={e => setEditExpiryDate(e.target.value)} min={todayISO()} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Max Submissions</label>
                <input type="number" min={1} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700" value={editMaxSub} onChange={e => setEditMaxSub(e.target.value)} placeholder="Unlimited" />
                <p className="mt-1 text-[11px] text-slate-400">Leave empty for unlimited submissions</p>
              </div>
              <button onClick={handleSaveEdit} disabled={!editTitle.trim()} className="w-full rounded-xl bg-brand-700 py-2.5 text-sm font-bold text-white hover:bg-brand-800 disabled:opacity-50">
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Links list */}
      {links.length === 0 ? (
        <div className="rounded-xl bg-white py-16 text-center shadow-sm">
          <Link2 className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-500">No application links yet</p>
          <p className="text-xs text-slate-400 mt-1">Create a link to start collecting applications.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <PrototypeLinkNote />
          {links.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map(link => {
            const now = new Date();
            const expired = link.expiresAt && new Date(link.expiresAt) < now;
            const expiringSoon = link.active && !expired && link.expiresAt && (new Date(link.expiresAt).getTime() - now.getTime()) < 2 * 86400000;
            const appCount = loadApplications().filter(a => a.linkToken === link.token).length;
            return (
              <div key={link.token} className={`rounded-xl bg-white p-4 shadow-sm ${!link.active || expired ? "opacity-60" : ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-semibold text-slate-900">{link.jobTitle}</h4>
                      {!link.active && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">INACTIVE</span>}
                      {expired && link.active && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-600">EXPIRED</span>}
                      {expiringSoon && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-600">EXPIRES SOON</span>}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Created by {link.createdByName} · {friendlyDate(link.createdAt.slice(0, 10))}
                      {link.expiresAt && ` · Expires ${friendlyDate(link.expiresAt.slice(0, 10))}`}
                      {link.maxSubmissions && ` · Max ${link.maxSubmissions} submissions`}
                    </p>
                    <p className="mt-1 text-xs font-medium text-slate-600">{appCount} application{appCount !== 1 ? "s" : ""} received</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => openEdit(link)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-700" title="Edit link">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => copyLink(link.token)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-700" title="Copy link">
                      {copied === link.token ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                    </button>
                    {link.active ? (
                      <button onClick={() => { deactivateLink(link.token); onReload(); }} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-500" title="Deactivate">
                        <XCircle className="h-4 w-4" />
                      </button>
                    ) : (
                      <button onClick={() => { reactivateLink(link.token); onReload(); }} className="rounded-lg p-2 text-slate-400 hover:bg-emerald-50 hover:text-emerald-500" title="Reactivate">
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                    )}
                    <button onClick={() => setConfirmDeleteToken(link.token)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-500" title="Delete">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {confirmDeleteToken === link.token && (
                  <InlineConfirm
                    className="mt-3"
                    message="Delete this link? Applications already received will not be deleted."
                    confirmLabel="Delete"
                    onConfirm={() => { deleteLink(link.token); setConfirmDeleteToken(null); onReload(); }}
                    onCancel={() => setConfirmDeleteToken(null)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
