"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { updateManagerNotes, type JobApplication } from "@/lib/job-applications-store";
import { Panel } from "../ui";

/** Internal notes (never shown to the candidate). The text lives in the detail so Back can warn. */
export function NotesTab({ app, notes, onChange }: { app: JobApplication; notes: string; onChange: (v: string) => void }) {
  const [saved, setSaved] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const dirty = notes !== app.managerNotes;

  function save() {
    updateManagerNotes(app.id, notes);
    setSaved(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSaved(false), 2000);
  }

  return (
    <Panel title="Internal notes" id="notes-panel" description="Visible to the hiring team only. Never sent to the candidate.">
      <form className="space-y-3" onSubmit={e => { e.preventDefault(); save(); }}>
        <FormField label="Notes" htmlFor="manager-notes" className="[&>label]:sr-only">
          <Textarea id="manager-notes" rows={8} value={notes} onChange={e => onChange(e.target.value)}
            placeholder="Impressions, salary expectations, references, anything the team should know" />
        </FormField>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <span role="status" className="text-sm text-muted">{saved && !dirty ? "Saved" : dirty ? "Unsaved changes" : ""}</span>
          {dirty && <Button type="button" variant="ghost" onClick={() => onChange(app.managerNotes)}>Discard</Button>}
          <Button type="submit" disabled={!dirty}>Save notes</Button>
        </div>
      </form>
    </Panel>
  );
}
