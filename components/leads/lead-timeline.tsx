"use client";

import { useState } from "react";
import { Clock, Plus, Trash2 } from "lucide-react";
import { CATEGORY_DOT } from "@/lib/category-palette";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";
import {
  type Lead, type LeadAction, type LeadNote, type LeadsIdentity, type StageChange,
  ACTION_COLORS, addReply, addLeadNote, deleteLeadNote,
} from "@/lib/leads-store";
import { isLeadsReadOnly } from "@/lib/access";
import { fmtDateGB, nameInitials } from "@/lib/format";
import { avatarColor, fmtDateTime, isLRNote } from "./helpers";

interface TimelineEvent {
  kind: "created" | "assigned" | "stage" | "action" | "note";
  ts: string;
  action?: LeadAction;
  stage?: StageChange;
  note?: LeadNote;
}

function buildTimeline(lead: Lead, actions: LeadAction[], notes: LeadNote[], stageChanges: StageChange[]): TimelineEvent[] {
  const events: TimelineEvent[] = [
    { kind: "created", ts: lead.createdAt || lead.leadDate },
    ...(lead.assignedAt ? [{ kind: "assigned" as const, ts: lead.assignedAt }] : []),
    ...stageChanges.map(sc => ({ kind: "stage" as const, ts: sc.changedAt, stage: sc })),
    ...actions.map(a => ({ kind: "action" as const, ts: a.createdAt, action: a })),
    ...notes.filter(n => !isLRNote(n.comment)).map(n => ({ kind: "note" as const, ts: n.createdAt, note: n })),
  ];
  return events.sort((a, b) => b.ts.localeCompare(a.ts));
}

interface LeadTimelineProps {
  lead: Lead;
  identity: LeadsIdentity;
  actions: LeadAction[];
  notes: LeadNote[];
  stageChanges: StageChange[];
  onAddAction: () => void;
  onRefresh: () => void;
}

export function LeadTimeline({ lead, identity, actions, notes, stageChanges, onAddAction, onRefresh }: LeadTimelineProps) {
  const [noteText, setNoteText] = useState("");
  const [replyTo, setReplyTo]   = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [noteToDelete, setNoteToDelete] = useState<LeadNote | null>(null);

  const readOnly = isLeadsReadOnly(identity.employeeRole);
  const events   = buildTimeline(lead, actions, notes, stageChanges);

  function submitNote() {
    if (!noteText.trim()) return;
    addLeadNote({ leadId: lead.id, comment: noteText.trim(), createdById: identity.employeeId, createdByName: identity.employeeName });
    setNoteText("");
    onRefresh();
  }

  function submitReply(actionId: string) {
    if (!replyText.trim()) return;
    addReply(actionId, { comment: replyText.trim(), createdById: identity.employeeId, createdByName: identity.employeeName });
    setReplyText(""); setReplyTo(null);
    onRefresh();
  }

  const nextAction = lead.nextActionDate ? new Date(lead.nextActionDate) : null;
  const isOverdue  = nextAction ? nextAction < new Date() : false;

  return (
    <div className="flex flex-col gap-4">
      {/* Composers */}
      {!readOnly && (
        <div className="rounded-2xl border border-border bg-surface-card p-4">
          <div className="mb-3 flex items-center gap-2">
            <button onClick={onAddAction}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-brand-700 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">
              <Plus className="h-4 w-4" /> Add Action
            </button>
          </div>
          <div className="flex items-start gap-2">
            <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white mt-0.5", avatarColor(identity.employeeName))}>
              {nameInitials(identity.employeeName)}
            </div>
            <div className="flex-1">
              <textarea value={noteText} onChange={e => setNoteText(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submitNote(); }}
                rows={2} placeholder="Add a note… (Ctrl+Enter to post)"
                className="w-full resize-none rounded-lg border border-border bg-surface-raised px-3 py-2 text-sm text-primary placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand-600 dark:bg-slate-800" />
              {noteText.trim() && (
                <div className="mt-1.5 flex justify-end gap-2">
                  <button onClick={() => setNoteText("")} className="rounded px-2 py-1 text-xs text-muted hover:text-primary">Cancel</button>
                  <Button size="sm" onClick={submitNote} className="bg-brand-700 hover:bg-brand-800 text-white">Post</Button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Next action highlight */}
      {nextAction && (
        <div className={cn("flex items-center gap-3 rounded-2xl border px-5 py-3.5",
          isOverdue ? "border-danger-500/30 bg-danger-50 dark:border-danger-500/20 dark:bg-danger-500/5"
                    : "border-warning-200 bg-warning-50 dark:border-warning-700/40 dark:bg-warning-500/5")}>
          <Clock className={cn("h-4 w-4 shrink-0", isOverdue ? "text-danger-500" : "text-warning-700 dark:text-warning-500")} />
          <div className="flex-1">
            <p className={cn("text-xs font-semibold", isOverdue ? "text-danger-700 dark:text-danger-400" : "text-warning-700 dark:text-warning-500")}>
              {isOverdue ? "Overdue" : "Next action"}
            </p>
            <p className={cn("text-sm font-medium", isOverdue ? "text-danger-700 dark:text-danger-400" : "text-warning-700 dark:text-warning-500")}>
              {fmtDateGB(lead.nextActionDate || "")}
            </p>
          </div>
          {lead.lastActionType && (
            <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", ACTION_COLORS[lead.lastActionType])}>
              {lead.lastActionType}
            </span>
          )}
        </div>
      )}

      {/* Unified timeline */}
      <div className="rounded-2xl border border-border bg-surface-card p-5">
        <h3 className="mb-4 text-xs font-semibold uppercase tracking-wide text-muted">{events.length} events</h3>

        {events.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted italic">No activity yet.</p>
        ) : (
          <div className="relative border-l-2 border-border pl-5">
            {events.map((ev, idx) => {
              if (ev.kind === "created") return (
                <TimelineItem key={`cr-${idx}`} dot={CATEGORY_DOT.blue} date={ev.ts}
                  label="Lead created" desc={`by ${lead.submittedByName} · ${lead.channel}`} />
              );
              if (ev.kind === "assigned") return (
                <TimelineItem key={`as-${idx}`} dot={CATEGORY_DOT.amber} date={ev.ts}
                  label="Lead assigned" desc={`to ${lead.assignedToName ?? "—"} by ${lead.assignedByName ?? "—"}`} />
              );
              if (ev.kind === "stage" && ev.stage) return (
                <TimelineItem key={ev.stage.id} dot={CATEGORY_DOT.teal} date={ev.ts}
                  label={`Status: ${ev.stage.fromStatus} → ${ev.stage.toStatus}`}
                  desc={`by ${ev.stage.changedByName}`} />
              );
              if (ev.kind === "note" && ev.note) {
                const note = ev.note;
                return (
                  <div key={note.id} className="relative mb-5 last:mb-0">
                    <div className="absolute -left-[27px] top-2 h-2.5 w-2.5 rounded-full bg-info-500 ring-2 ring-surface-card" />
                    <div className="rounded-lg border border-border bg-surface-raised p-3">
                      <div className="mb-1 flex items-center gap-2">
                        <div className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white", avatarColor(note.createdByName))}>
                          {nameInitials(note.createdByName)}
                        </div>
                        <span className="text-xs font-medium text-primary">{note.createdByName}</span>
                        <span className="ml-auto text-[10px] text-muted">{fmtDateTime(note.createdAt)}</span>
                        {note.createdById === identity.employeeId && !readOnly && (
                          <button onClick={() => setNoteToDelete(note)} aria-label="Delete note"
                            className="rounded p-0.5 text-muted hover:text-danger-500"><Trash2 className="h-3 w-3" /></button>
                        )}
                      </div>
                      <p className="text-sm text-secondary"><bdi>{note.comment}</bdi></p>
                    </div>
                  </div>
                );
              }
              if (ev.kind === "action" && ev.action) {
                const a = ev.action;
                return (
                  <div key={a.id} className="relative mb-5 last:mb-0">
                    <div className={cn("absolute -left-[27px] top-2 h-2.5 w-2.5 rounded-full ring-2 ring-surface-card", a.answered ? "bg-success-500" : "bg-danger-500")} />
                    <div className="rounded-lg border border-border p-4">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <div className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white", avatarColor(a.createdByName))}>
                          {nameInitials(a.createdByName)}
                        </div>
                        <span className="text-sm font-medium text-primary">{a.createdByName}</span>
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", ACTION_COLORS[a.actionType])}>{a.actionType}</span>
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", a.answered ? "bg-success-50 text-success-700 dark:bg-success-500/10 dark:text-success-500" : "bg-danger-50 text-danger-700 dark:bg-danger-500/10 dark:text-danger-400")}>
                          {a.answered ? "✓ Answered" : "No Response"}
                        </span>
                        <span className="ml-auto text-[10px] text-muted">{fmtDateTime(a.createdAt)}</span>
                      </div>
                      {a.comment && <p className="mb-2 text-sm text-secondary"><bdi>{a.comment}</bdi></p>}
                      <p className="text-[10px] text-muted">Next action: {fmtDateGB(a.stageDate)}</p>

                      {a.replies.length > 0 && (
                        <div className="ml-9 mt-2 space-y-2 border-l-2 border-border pl-3">
                          {a.replies.map(r => (
                            <div key={r.id} className="flex items-start gap-2 rounded-lg bg-surface-raised p-2">
                              <div className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white", avatarColor(r.createdByName))}>
                                {nameInitials(r.createdByName)}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-medium text-primary">{r.createdByName}</span>
                                  <span className="ml-auto text-[10px] text-muted">{fmtDateTime(r.createdAt)}</span>
                                </div>
                                <p className="text-xs text-secondary"><bdi>{r.comment}</bdi></p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {!readOnly && replyTo !== a.id && (
                        <button onClick={() => { setReplyTo(a.id); setReplyText(""); }}
                          className="mt-2 text-xs text-muted hover:text-brand-700">↩ Reply</button>
                      )}
                      {replyTo === a.id && (
                        <div className="mt-2 flex gap-2">
                          <input value={replyText} onChange={e => setReplyText(e.target.value)}
                            placeholder="Write a reply…" onKeyDown={e => { if (e.key === "Enter") submitReply(a.id); }}
                            className="flex-1 rounded-lg border border-border bg-surface-raised px-3 py-1.5 text-sm text-primary focus:outline-none focus:ring-2 focus:ring-brand-600 dark:bg-slate-800" />
                          <Button size="sm" onClick={() => submitReply(a.id)} className="bg-brand-700 hover:bg-brand-800 text-white">Reply</Button>
                          <button onClick={() => setReplyTo(null)} className="text-xs text-muted hover:text-primary">Cancel</button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              }
              return null;
            })}
          </div>
        )}
      </div>
      <ConfirmDialog
        open={noteToDelete !== null}
        onOpenChange={(open) => { if (!open) setNoteToDelete(null); }}
        title="Delete this note?"
        description={noteToDelete ? `"${noteToDelete.comment.length > 80 ? `${noteToDelete.comment.slice(0, 80)}…` : noteToDelete.comment}" is removed from this lead's timeline. This cannot be undone.` : undefined}
        confirmLabel="Delete note"
        onConfirm={() => { if (noteToDelete) { deleteLeadNote(noteToDelete.id); onRefresh(); } }}
      />
    </div>
  );
}

function TimelineItem({ dot, date, label, desc }: { dot: string; date: string; label: string; desc: string }) {
  return (
    <div className="relative mb-5 last:mb-0">
      <div className={cn("absolute -left-[27px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface-card", dot)} />
      <p className="text-[10px] text-muted">{fmtDateTime(date)}</p>
      <p className="mt-0.5 text-sm font-medium text-primary">{label}</p>
      <p className="text-xs text-secondary">{desc}</p>
    </div>
  );
}
