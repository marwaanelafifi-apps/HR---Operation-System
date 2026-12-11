"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { completeExam, examAllowedExits, examLockEnabled, updateExamSettings, type Exam, type JobApplication } from "@/lib/job-applications-store";

export const ALLOWED_EXIT_OPTIONS = [
  { value: 0, label: "None: lock on the first exit" },
  { value: 1, label: "1 warning, then lock (recommended)" },
  { value: 2, label: "2 warnings, then lock" },
  { value: 3, label: "3 warnings, then lock" },
];

/** Lock switch + warnings select, shared by the schedule and settings dialogs. */
export function LockSettingsFields({ idPrefix, lockEnabled, allowedExits, onLock, onExits }: {
  idPrefix: string; lockEnabled: boolean; allowedExits: number; onLock: (v: boolean) => void; onExits: (v: number) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <Switch id={`${idPrefix}-lock`} checked={lockEnabled} onCheckedChange={onLock} className="mt-0.5" />
        <label htmlFor={`${idPrefix}-lock`} className="text-sm text-primary">
          Lock the exam and auto-submit the answers when the candidate leaves the exam page (switches app, minimizes, locks the phone, exits full screen or reloads)
          <span className="mt-0.5 block text-xs text-muted">Every exit is logged either way.</span>
        </label>
      </div>
      <FormField label="Warnings before locking" htmlFor={`${idPrefix}-exits`}>
        <Select value={String(allowedExits)} onValueChange={v => onExits(Number(v))} disabled={!lockEnabled}>
          <SelectTrigger id={`${idPrefix}-exits`} className="sm:w-64"><SelectValue /></SelectTrigger>
          <SelectContent>
            {ALLOWED_EXIT_OPTIONS.map(o => <SelectItem key={o.value} value={String(o.value)}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </FormField>
    </div>
  );
}

/** Change proctoring for an exam that is not scored yet. Saves on each change, as before. */
export function ExamSettingsDialog({ app, exam, onOpenChange }: { app: JobApplication; exam: Exam | null; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={!!exam} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Anti-cheating settings</DialogTitle>
          <DialogDescription>{exam?.title}. Changes save as you make them and apply the next time the candidate opens the exam link.</DialogDescription>
        </DialogHeader>
        {exam && (
          <LockSettingsFields idPrefix={`set-${exam.id}`} lockEnabled={examLockEnabled(exam)} allowedExits={examAllowedExits(exam)}
            onLock={v => updateExamSettings(app.id, exam.id, { lockEnabled: v })}
            onExits={v => updateExamSettings(app.id, exam.id, { allowedExits: v })} />
        )}
        <DialogFooter><Button onClick={() => onOpenChange(false)}>Done</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Record the score of a submitted exam. The score is required; notes are optional. */
export function RecordScoreDialog({ app, exam, onOpenChange }: { app: JobApplication; exam: Exam | null; onOpenChange: (o: boolean) => void }) {
  const [score, setScore] = useState("");
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);
  useEffect(() => { if (exam) { setScore(""); setNotes(""); setTried(false); } }, [exam]);

  function save() {
    setTried(true);
    if (!exam || !score.trim()) return;
    completeExam(app.id, exam.id, score, notes);
    onOpenChange(false);
  }

  return (
    <Dialog open={!!exam} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Record score</DialogTitle>
          <DialogDescription>{exam?.title} · {app.fullName}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); save(); }}>
          <FormField label="Score" htmlFor="ex-score" required error={tried && !score.trim() ? "Enter the score." : undefined}>
            <Input id="ex-score" value={score} onChange={e => setScore(e.target.value)} placeholder="e.g. 85/100" />
          </FormField>
          <FormField label="Exam notes" htmlFor="ex-notes">
            <Textarea id="ex-notes" rows={3} value={notes} onChange={e => setNotes(e.target.value)} placeholder="What stood out in the answers" />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">Save score</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
