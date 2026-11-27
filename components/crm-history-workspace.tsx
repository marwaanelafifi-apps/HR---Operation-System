"use client";

import { useEffect, useState } from "react";
import {
  Check, ChevronDown, ChevronUp, Clock, ExternalLink, Lock, Phone, PhoneCall, Users,
} from "lucide-react";

function WAIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
    </svg>
  );
}
import { Badge } from "@/components/ui/badge";
import {
  loadDailyTasks, loadCustomTaskCompletions, loadCRMRequests, onCRMChanged,
  type AdsTaskData, type CallsTaskData, type CRMRequest, type DailyTask,
  type KnowledgeTaskData, type RotationTaskData,
} from "@/lib/crm-store";
import { loadActions, loadLeads, type LeadAction } from "@/lib/leads-store";
import { loadCRMTaskConfig } from "@/lib/crm-task-config";
import { UnitTableView, unitRowHasContent } from "@/components/ui/unit-table-editor";
import { useIdentity } from "@/components/identity-context";

// ── Helpers ───────────────────────────────────────────────────────────────────
function todayISO() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }

function friendlyDate(iso: string) {
  const d = new Date(`${iso}T00:00`);
  const today = todayISO();
  const yd = new Date(); yd.setDate(yd.getDate() - 1);
  const yesterday = `${yd.getFullYear()}-${String(yd.getMonth()+1).padStart(2,"0")}-${String(yd.getDate()).padStart(2,"0")}`;
  if (iso === today) return "Today";
  if (iso === yesterday) return "Yesterday";
  return d.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" });
}

function fmtDuration(seconds?: number): string | null {
  if (!seconds || seconds <= 0) return null;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

const TASK_TYPE_LABELS: Record<string, string> = {
  ads: "Ads & WhatsApp Campaign",
  knowledge: "Projects in Market",
  calls: "Calls Log",
  rotation: "Rotation",
};

// ── Entry card ────────────────────────────────────────────────────────────────
interface HistoryEntry {
  id: string;
  date: string;
  entryType: "task" | "request" | "lead-action";
  taskType?: string;
  label: string;
  phone?: string;
  submittedAt: string;
  durationSeconds?: number;
  wasBlocked?: boolean;
  detail: React.ReactNode;
}

function EntryCard({ entry }: { entry: HistoryEntry }) {
  const [open, setOpen] = useState(false);
  const dur = fmtDuration(entry.durationSeconds);
  const timeLabel = fmtTime(entry.submittedAt);

  const iconBg = entry.entryType === "request"
    ? "bg-sky-100 dark:bg-sky-950"
    : entry.entryType === "lead-action"
    ? "bg-violet-100 dark:bg-violet-950"
    : "bg-emerald-100 dark:bg-emerald-950";
  const IconEl = entry.entryType === "request"
    ? <Users className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
    : entry.entryType === "lead-action"
    ? <PhoneCall className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
    : <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />;

  return (
    <div className="rounded-2xl border border-[#DCE9E6] bg-white dark:border-slate-700 dark:bg-slate-900">
      {/* Header row: toggle button + phone actions side-by-side (not nested) */}
      <div className="flex items-center gap-2 px-5 py-4">
        <button
          onClick={() => setOpen(o => !o)}
          className="flex flex-1 min-w-0 items-center gap-3 text-left"
        >
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${iconBg}`}>
            {IconEl}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-slate-900 dark:text-white">{entry.label}</p>
            <div className="mt-0.5 flex items-center gap-3 text-xs text-slate-400">
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3" />{timeLabel}
              </span>
              {dur && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  {dur}
                </span>
              )}
              {entry.wasBlocked && (
                <span className="flex items-center gap-1 text-rose-500">
                  <Lock className="h-3 w-3" /> Locked
                </span>
              )}
            </div>
          </div>
        </button>
        {entry.phone && (
          <div className="flex shrink-0 items-center gap-1">
            <a href={`tel:${entry.phone}`}
              className="grid h-7 w-7 place-items-center rounded-full bg-[#E8F3F1] text-[#0B4F4B] transition hover:bg-[#DCE9E6] dark:bg-[#133E3C] dark:text-[#8FD4C6]">
              <Phone className="h-3.5 w-3.5" />
            </a>
            <a href={`https://wa.me/${entry.phone.replace(/\D/g,"")}`} target="_blank" rel="noreferrer"
              className="grid h-7 w-7 place-items-center rounded-full bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400">
              <WAIcon />
            </a>
          </div>
        )}
        <button onClick={() => setOpen(o => !o)} className="shrink-0 pl-1" tabIndex={-1} aria-hidden="true">
          {open ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
        </button>
      </div>
      {open && (
        <div className="border-t border-[#DCE9E6] px-5 py-4 text-sm dark:border-slate-700">
          {entry.detail}
        </div>
      )}
    </div>
  );
}

// ── Detail renderers ──────────────────────────────────────────────────────────
function AdsDetail({ data }: { data: AdsTaskData }) {
  return (
    <div className="space-y-2">
      {data.urls.map((url, i) => (
        <div key={i} className="flex items-start gap-2">
          <span className="mt-0.5 shrink-0 font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]">{i + 1}.</span>
          <div className="min-w-0">
            <span className="font-medium text-slate-500">{data.platform?.[i] ?? "Link"} — </span>
            <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-[#0B4F4B] underline dark:text-[#8FD4C6]">
              {url}<ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </div>
        </div>
      ))}
    </div>
  );
}

function KnowledgeDetail({ data }: { data: KnowledgeTaskData }) {
  if (data.voiceNoteTranscript) {
    return (
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Voice note · {data.voiceNoteLanguage === "ar" ? "Arabic" : "English"}
        </p>
        <p className="leading-6 text-slate-700 dark:text-slate-200" dir={data.voiceNoteLanguage === "ar" ? "rtl" : "ltr"}>
          {data.voiceNoteTranscript}
        </p>
      </div>
    );
  }

  const a = data.assessment;

  // Groups: each section is [title, fields[]]
  const sections: Array<{ title: string; fields: Array<[string, string | undefined]> }> = [
    {
      title: "Overview",
      fields: [
        ["Project Name", a.projectName],
        ["Company Name", a.companyName],
        ["Previous Projects / Owner History", a.previousWork],
        ["Location", a.location],
      ],
    },
    {
      title: "Project Details",
      fields: [
        ["Project Acres", a.projectArea],
        ["Details & Facilities", a.projectDetails],
        // legacy free-text, only shown when no structured table exists
        ["Unit Types", a.unitTypes],
        ["Prices & Acres", a.pricesAndAcres],
        ["Payment Plan", a.paymentPlan],
      ],
    },
    {
      title: "Specifications",
      fields: [
        ["Finishing Type", a.finishingType],
        ["Construction", a.construction],
        ["Delivery Date", a.deliveryDate],
        ["Maintenance", a.maintenance],
        ["Engineering Consultant", a.investorType],
        ["Management & Operations", a.managementAndOperations],
        ["Terms of Operating Contract", a.termsOfContract],
      ],
    },
    {
      title: "Analysis",
      fields: [
        ["Selling Points", a.sellingPoints],
        ["Weakness Points", a.weaknessPoints],
        ["Additional Notes", a.additionalNotes],
      ],
    },
  ];

  function isArabic(text: string) { return /[؀-ۿ]/.test(text); }

  const unitRows = (a.unitTable ?? []).filter(unitRowHasContent);

  return (
    <div className="space-y-5">
      {unitRows.length > 0 && (
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-[#0B4F4B] dark:text-[#8FD4C6]">Units</p>
          <UnitTableView rows={unitRows} />
        </div>
      )}

      {sections.map(({ title, fields }) => {
        const visible = fields.filter(([, v]) => v);
        if (visible.length === 0) return null;
        return (
          <div key={title}>
            <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-[#0B4F4B] dark:text-[#8FD4C6]">{title}</p>
            <div className="space-y-2">
              {visible.map(([label, value]) => (
                <div key={label} className="rounded-xl bg-[#F5F8F7] px-3 py-2 dark:bg-slate-800">
                  <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
                  <p
                    className="text-sm leading-6 text-slate-800 dark:text-slate-100"
                    dir={isArabic(value!) ? "rtl" : "ltr"}
                  >
                    {value}
                  </p>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CallsDetail({ data }: { data: CallsTaskData }) {
  const total = data.freshCalls + data.oldCalls + data.delayCalls;
  return (
    <div className="flex flex-wrap gap-6">
      <div><span className="font-semibold text-emerald-600">{data.freshCalls}</span><span className="ml-1.5 text-slate-500">Fresh</span></div>
      <div><span className="font-semibold text-sky-600">{data.oldCalls}</span><span className="ml-1.5 text-slate-500">Old</span></div>
      <div><span className="font-semibold text-amber-600">{data.delayCalls}</span><span className="ml-1.5 text-slate-500">Delay</span></div>
      <div className="ml-auto"><span className="font-semibold text-slate-700 dark:text-slate-200">{total}</span><span className="ml-1.5 text-slate-500">Total</span></div>
    </div>
  );
}

function RotationDetail({ data }: { data: RotationTaskData }) {
  return (
    <div className="space-y-1">
      {data.rotatedWithNames.length > 0 && (
        <p><span className="font-semibold text-slate-500">Rotated with: </span>{data.rotatedWithNames.join(", ")}</p>
      )}
      {data.notes && <p><span className="font-semibold text-slate-500">Notes: </span>{data.notes}</p>}
    </div>
  );
}

function LeadActionDetail({ action, clientName }: { action: LeadAction; clientName: string }) {
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <span className="shrink-0 font-semibold text-slate-500">Client:</span>
        <span className="text-slate-700 dark:text-slate-200">{clientName}</span>
      </div>
      <div className="flex gap-2">
        <span className="shrink-0 font-semibold text-slate-500">Action:</span>
        <span className="text-slate-700 dark:text-slate-200">{action.actionType}</span>
      </div>
      {action.comment && (
        <div className="mt-1 rounded-xl bg-[#F5F8F7] p-3 dark:bg-slate-800">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Comment</p>
          <p className="mt-1 text-slate-700 dark:text-slate-200">{action.comment}</p>
        </div>
      )}
      {action.replies.length > 0 && (
        <p className="text-xs text-slate-400">{action.replies.length} repl{action.replies.length !== 1 ? "ies" : "y"}</p>
      )}
    </div>
  );
}

function RequestDetail({ req }: { req: CRMRequest }) {
  return (
    <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
      {req.clientName && (
        <div className="flex gap-2">
          <span className="shrink-0 font-semibold text-slate-500">Client:</span>
          <span className="text-slate-700 dark:text-slate-200">{req.clientName}</span>
        </div>
      )}
      {req.clientNumber && (
        <div className="flex gap-2">
          <span className="shrink-0 font-semibold text-slate-500">Phone:</span>
          <span className="text-slate-700 dark:text-slate-200">{req.clientNumber}</span>
        </div>
      )}
      {req.leadSource && (
        <div className="flex gap-2">
          <span className="shrink-0 font-semibold text-slate-500">Lead Source:</span>
          <span className="text-slate-700 dark:text-slate-200">{req.leadSource}</span>
        </div>
      )}
      {req.budget && (
        <div className="flex gap-2">
          <span className="shrink-0 font-semibold text-slate-500">Budget:</span>
          <span className="text-slate-700 dark:text-slate-200">{req.budget}</span>
        </div>
      )}
      {req.feedback && (
        <div className="col-span-2 mt-1 rounded-xl bg-[#F5F8F7] p-3 dark:bg-slate-800">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Feedback / Notes</p>
          <p className="mt-1 text-slate-700 dark:text-slate-200">{req.feedback}</p>
        </div>
      )}
    </div>
  );
}

// ── Build entry list ──────────────────────────────────────────────────────────
function buildEntries(ME_ID: string): HistoryEntry[] {
  const entries: HistoryEntry[] = [];

  // Standard daily tasks
  const dailyTasks = loadDailyTasks().filter(t => t.employeeId === ME_ID);
  for (const t of dailyTasks) {
    let detail: React.ReactNode = null;
    const data = t.data;
    if (t.taskType === "ads") detail = <AdsDetail data={data as AdsTaskData} />;
    else if (t.taskType === "knowledge") detail = <KnowledgeDetail data={data as KnowledgeTaskData} />;
    else if (t.taskType === "calls") detail = <CallsDetail data={data as CallsTaskData} />;
    else if (t.taskType === "rotation") detail = <RotationDetail data={data as RotationTaskData} />;

    entries.push({
      id: t.id,
      date: t.date,
      entryType: "task",
      taskType: t.taskType,
      label: TASK_TYPE_LABELS[t.taskType] ?? t.taskType,
      submittedAt: t.completedAt,
      durationSeconds: (t as DailyTask & { durationSeconds?: number }).durationSeconds,
      detail,
    });
  }

  // Custom task completions
  const customCompletions = loadCustomTaskCompletions().filter(c => c.employeeId === ME_ID);
  const cfg = loadCRMTaskConfig();
  for (const c of customCompletions) {
    const task = cfg.customTasks.find(ct => ct.id === c.taskId);
    entries.push({
      id: c.id,
      date: c.date,
      entryType: "task",
      taskType: "custom",
      label: task?.labelEn ?? "Custom Task",
      submittedAt: c.completedAt,
      durationSeconds: c.durationSeconds,
      wasBlocked: c.wasBlocked,
      detail: c.note ? <p className="text-slate-700 dark:text-slate-200">{c.note}</p> : null,
    });
  }

  // Client requests
  const requests = loadCRMRequests().filter(r => r.employeeId === ME_ID);
  for (const r of requests) {
    entries.push({
      id: r.id,
      date: r.date,
      entryType: "request",
      label: `Client Request — ${r.clientName}`,
      phone: r.clientNumber || undefined,
      submittedAt: r.submittedAt,
      detail: <RequestDetail req={r} />,
    });
  }

  // Lead actions logged by this user
  const leadMap = new Map(loadLeads().map(l => [l.id, l.clientName]));
  const leadActions = loadActions().filter(a => a.createdById === ME_ID);
  for (const a of leadActions) {
    const clientName = leadMap.get(a.leadId) ?? "Unknown client";
    const d = new Date(a.createdAt);
    const date = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
    entries.push({
      id: a.id,
      date,
      entryType: "lead-action",
      taskType: "lead-action",
      label: `${a.actionType} — ${clientName}`,
      submittedAt: a.createdAt,
      detail: <LeadActionDetail action={a} clientName={clientName} />,
    });
  }

  // Sort most-recent first
  return entries.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

// ── Filter options ────────────────────────────────────────────────────────────
const FILTER_OPTIONS = [
  { value: "all",         label: "All" },
  { value: "ads",         label: "Ads" },
  { value: "knowledge",   label: "Projects in Market" },
  { value: "calls",       label: "Calls" },
  { value: "rotation",    label: "Rotation" },
  { value: "custom",      label: "Custom tasks" },
  { value: "requests",    label: "Client Requests" },
  { value: "lead-action", label: "Lead Actions" },
];

function matchesFilter(entry: HistoryEntry, filterType: string): boolean {
  if (filterType === "all") return true;
  if (filterType === "requests") return entry.entryType === "request";
  if (filterType === "lead-action") return entry.entryType === "lead-action";
  return entry.taskType === filterType;
}

// ── Main workspace ────────────────────────────────────────────────────────────
export function CRMHistoryWorkspace() {
  const { employeeId: ME_ID } = useIdentity();
  const [ready, setReady] = useState(false);
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [filterType, setFilterType] = useState<string>("all");

  useEffect(() => {
    function refresh() { setEntries(buildEntries(ME_ID)); }
    refresh();
    setReady(true);
    const unsub = onCRMChanged(refresh);
    return unsub;
  }, []);

  if (!ready) return null;

  const filtered = entries.filter(e => matchesFilter(e, filterType));

  const byDate = filtered.reduce<Record<string, HistoryEntry[]>>((acc, e) => {
    (acc[e.date] ??= []).push(e);
    return acc;
  }, {});
  const sortedDates = Object.keys(byDate).sort((a, b) => b.localeCompare(a));

  const taskCount       = entries.filter(e => e.entryType === "task").length;
  const requestCount    = entries.filter(e => e.entryType === "request").length;
  const leadActionCount = entries.filter(e => e.entryType === "lead-action").length;

  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">My History</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {taskCount} task{taskCount !== 1 ? "s" : ""} · {requestCount} client request{requestCount !== 1 ? "s" : ""}{leadActionCount > 0 ? ` · ${leadActionCount} lead action${leadActionCount !== 1 ? "s" : ""}` : ""}
          </p>
        </div>
        <Badge tone={entries.length > 0 ? "success" : "default"}>
          {entries.length} total
        </Badge>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-2">
        {FILTER_OPTIONS.map(opt => (
          <button
            key={opt.value}
            onClick={() => setFilterType(opt.value)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${filterType === opt.value ? "bg-[#0B4F4B] text-white dark:bg-[#2E7D76]" : "bg-[#F5F8F7] text-slate-600 hover:bg-[#E8F3F1] dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"}`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Entries grouped by date */}
      {sortedDates.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE9E6] bg-[#F5F8F7] px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-800">
          <p className="text-slate-500 dark:text-slate-400">No entries yet.</p>
        </div>
      ) : (
        sortedDates.map(date => (
          <div key={date}>
            <div className="mb-3 flex items-center gap-3">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{friendlyDate(date)}</p>
              <div className="flex-1 border-t border-[#DCE9E6] dark:border-slate-700" />
              <span className="rounded-full bg-[#E8F3F1] px-2 py-0.5 text-xs font-semibold text-[#0B4F4B] dark:bg-[#0B2927] dark:text-[#8FD4C6]">
                {byDate[date].length} entr{byDate[date].length !== 1 ? "ies" : "y"}
              </span>
            </div>
            <div className="space-y-3">
              {byDate[date].map(entry => <EntryCard key={entry.id} entry={entry} />)}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
