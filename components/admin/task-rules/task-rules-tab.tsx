"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, RotateCcw } from "lucide-react";
import { SaveBar } from "@/components/admin/shared/save-bar";
import { useUnsavedGuard } from "@/components/admin/shared/unsaved-guard";
import { useIdentity } from "@/components/identity-context";
import { logAuditEvent } from "@/lib/audit-log";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_CONFIG, loadCRMTaskConfig, onCRMTaskConfigChanged, saveCRMTaskConfig,
  type CRMTasksConfig, type CustomTask, type KnowledgeFieldConfig, type TaskAttachment, type TaskLink,
} from "@/lib/crm-task-config";
import { clampTarget, configChanges, isConfigDirty, resetSummary, TARGET_LIMITS, type TargetKey } from "@/lib/crm-task-rules";
import { todayISO } from "@/lib/format";
import { uid } from "@/lib/ids";
import { AssessmentFields } from "./assessment-fields";
import { CustomTaskCard } from "./custom-task-card";
import { TargetStepper } from "./target-stepper";

type BuiltIn = "ads" | "knowledge" | "calls" | "rotation";
const BUILT_IN: { key: BuiltIn; label: string; help: string }[] = [
  { key: "ads", label: "Ads & WhatsApp Campaign", help: "Daily social media links." },
  { key: "knowledge", label: "Projects in Market", help: "Daily project assessments." },
  { key: "calls", label: "Calls", help: "Call activity by category." },
  { key: "rotation", label: "Rotation", help: "Team rotation with notes." },
];
const TARGETS: { key: TargetKey; label: string }[] = [
  { key: "requestsTarget", label: "Client requests" },
  { key: "meetingsTarget", label: "Meetings" },
  { key: "knowledgeTarget", label: "Projects in Market" },
];

/** Settings › CRM Task Rules (was /crm/settings). Edits stay local until Save. */
export function TaskRulesTab() {
  const identity = useIdentity();
  const [saved, setSaved] = useState<CRMTasksConfig | null>(null);
  const [config, setConfig] = useState<CRMTasksConfig>(DEFAULT_CONFIG);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [justSaved, setJustSaved] = useState(false);
  const [error, setError] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [deleting, setDeleting] = useState<CustomTask | null>(null);
  const dirtyRef = useRef(false);

  const dirty = saved !== null && isConfigDirty(saved, config);
  dirtyRef.current = dirty;
  const guard = useUnsavedGuard(dirty);

  useEffect(() => {
    const c = loadCRMTaskConfig();
    setSaved(c);
    setConfig(c);
    return onCRMTaskConfigChanged(() => {
      const next = loadCRMTaskConfig();
      setSaved(next);
      if (!dirtyRef.current) setConfig(next); // never overwrite edits in progress
    });
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!saved) return <TaskRulesSkeleton />;

  function update(partial: Partial<CRMTasksConfig>) {
    setConfig(prev => ({ ...prev, ...partial }));
    setJustSaved(false);
    setError("");
  }
  function save() {
    try {
      saveCRMTaskConfig(config);
      if (saved) logAuditEvent({ category: "crm", action: "crm_task_rules_saved", actorId: identity.employeeId, actorName: identity.employeeName, description: "CRM task rules changed", details: configChanges(saved, config) });
      setSaved(config);
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 2500);
    } catch {
      setError("Could not save: this browser's storage is full. Remove large files from custom tasks and try again.");
    }
  }
  function patchTask(id: string, fn: (t: CustomTask) => CustomTask) {
    update({ customTasks: config.customTasks.map(t => t.id === id ? fn(t) : t) });
  }
  function addTask() {
    const id = uid("custom");
    update({ customTasks: [...config.customTasks, { id, labelEn: "New task", labelAr: "مهمة جديدة", description: "", enabled: true, startDate: todayISO(), dueTime: "", recurrence: "once" }] });
    setOpen(prev => new Set(prev).add(id));
  }
  function addFile(taskId: string, file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const att: TaskAttachment = { id: uid("att"), name: file.name, mimeType: file.type || "application/octet-stream", sizeBytes: file.size, dataUrl: reader.result as string };
      setConfig(prev => ({ ...prev, customTasks: prev.customTasks.map(t => t.id === taskId ? { ...t, attachments: [...(t.attachments ?? []), att] } : t) }));
    };
    reader.readAsDataURL(file);
  }
  const setField = (key: string, patch: Partial<KnowledgeFieldConfig>) =>
    update({ knowledge: { ...config.knowledge, fields: config.knowledge.fields.map(f => f.key === key ? { ...f, ...patch } : f) } });

  return (
    <div className="space-y-6">
      <Section title="Daily targets" description="What each salesperson must reach every day.">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {TARGETS.map(t => (
            <TargetStepper key={t.key} id={t.key} label={t.label} value={config[t.key]} {...TARGET_LIMITS[t.key]} unit="a day" onChange={n => update({ [t.key]: clampTarget(t.key, n) })} />
          ))}
          {config.ads.enabled && (
            <TargetStepper id="adsLinkCount" label="Ads & WhatsApp links" value={config.ads.linkCount} {...TARGET_LIMITS.adsLinkCount} unit="links a day" onChange={n => update({ ads: { ...config.ads, linkCount: clampTarget("adsLinkCount", n) } })} />
          )}
        </div>
      </Section>

      <Section title="Active tasks" description="Turned-off tasks disappear from everyone's CRM daily tasks.">
        <ul className="divide-y divide-border">
          {BUILT_IN.map(b => (
            <li key={b.key} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="text-sm font-medium text-primary">{b.label}</p>
                <p className="text-xs text-muted">{b.help}</p>
              </div>
              <Switch checked={config[b.key].enabled} onCheckedChange={v => update({ [b.key]: { ...config[b.key], enabled: v } })} aria-label={`${b.label} active`} />
            </li>
          ))}
        </ul>
      </Section>

      {config.knowledge.enabled && (
        <AssessmentFields fields={config.knowledge.fields} onToggle={(k, enabled) => setField(k, { enabled })} onLabel={(k, lang, v) => setField(k, lang === "En" ? { labelEn: v } : { labelAr: v })} />
      )}

      <Section
        title="Custom tasks"
        description="Extra tasks every salesperson sees from the start date, once or on repeat."
        actions={<Button size="sm" className="whitespace-nowrap" onClick={addTask}><Plus className="h-4 w-4" aria-hidden /> Add task</Button>}
      >
        {config.customTasks.length === 0 ? (
          <EmptyState title="No custom tasks" description="Add one for a recurring report or a one-off assignment." />
        ) : (
          <ul className="-mx-4 divide-y divide-border border-y border-border last:-mb-4 last:border-b-0">
            {config.customTasks.map(t => (
              <CustomTaskCard
                key={t.id}
                task={t}
                onOpenLocks={() => guard.goToTab("locks")}
                open={open.has(t.id)}
                onToggleOpen={() => setOpen(prev => { const n = new Set(prev); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); return n; })}
                onChange={patch => patchTask(t.id, x => ({ ...x, ...patch }))}
                onDelete={() => setDeleting(t)}
                onAddLink={() => patchTask(t.id, x => ({ ...x, links: [...(x.links ?? []), { id: uid("lnk"), label: "", url: "" } as TaskLink] }))}
                onChangeLink={(id, patch) => patchTask(t.id, x => ({ ...x, links: (x.links ?? []).map(l => l.id === id ? { ...l, ...patch } : l) }))}
                onRemoveLink={id => patchTask(t.id, x => ({ ...x, links: (x.links ?? []).filter(l => l.id !== id) }))}
                onAddFile={f => addFile(t.id, f)}
                onRemoveFile={id => patchTask(t.id, x => ({ ...x, attachments: (x.attachments ?? []).filter(a => a.id !== id) }))}
              />
            ))}
          </ul>
        )}
      </Section>

      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => setConfirmReset(true)}><RotateCcw className="h-4 w-4" aria-hidden /> Reset to defaults</Button>
      </div>

      <SaveBar dirty={dirty} saved={justSaved} error={error} onSave={save} onDiscard={() => { setConfig(saved); setError(""); }}  />

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset CRM task rules?"
        description={resetSummary(config)}
        confirmLabel="Reset"
        variant="danger"
        onConfirm={() => update(DEFAULT_CONFIG)}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={o => { if (!o) setDeleting(null); }}
        title={`Delete "${deleting?.labelEn.trim() || "Untitled task"}"?`}
        description="Salespeople stop seeing this task once you save."
        confirmLabel="Delete task"
        variant="danger"
        onConfirm={() => { if (deleting) update({ customTasks: config.customTasks.filter(t => t.id !== deleting.id) }); setDeleting(null); }}
      />
    </div>
  );
}

function TaskRulesSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading CRM task rules">
      {[0, 1, 2].map(i => <Skeleton key={i} className="h-40 w-full" />)}
    </div>
  );
}
