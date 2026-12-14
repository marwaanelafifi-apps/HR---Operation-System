"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Mic, MicOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { UnitTableEditor, emptyUnitRow } from "@/components/ui/unit-table-editor";
import { addDailyTask, type KnowledgeTaskData, type ProjectAssessment, type ProjectType, type UnitRow } from "@/lib/crm-store";
import { useIdentity } from "@/components/identity-context";
import { todayISO } from "@/lib/format";
import type { KnowledgeFieldConfig } from "@/lib/crm-task-config";
import { type ISpeechRecognition } from "./voice-recorder";
import { inputCls, labelCls } from "./task-form-styles";

// ── Speech API global augmentation ───────────────────────────────────────────
// (declared in voice-recorder.tsx for the full runtime type; here we only use ISpeechRecognition)

const EMPTY_ASSESSMENT: ProjectAssessment = {
  salesName: "", date: todayISO(),
  projectName: "", companyName: "", previousWork: "", location: "",
  projectArea: "", projectDetails: "",
  unitTable: [emptyUnitRow()],
  paymentPlan: "", finishingType: "", construction: "", deliveryDate: "",
  maintenance: "", investorType: "", managementAndOperations: "",
  termsOfContract: "", sellingPoints: "", weaknessPoints: "", additionalNotes: "",
  owner: "",
};

const PROJECT_TYPES: { type: ProjectType; icon: string; desc: string }[] = [
  { type: "Residential",             icon: "🏠", desc: "Apartments, villas, compounds" },
  { type: "Service Hotel Apartment", icon: "🏨", desc: "Serviced residences, hotel apartments" },
  { type: "Commercial",              icon: "🏢", desc: "Retail, offices, mixed-use" },
  { type: "Administrative - Clinic", icon: "🏥", desc: "Administrative buildings, medical" },
];

export function ProjectTypeSelector({ onSelect }: { onSelect: (t: ProjectType) => void }) {
  return (
    <div className="p-1">
      <p className="mb-4 text-sm text-slate-500">Select the project type to continue</p>
      <div className="grid grid-cols-2 gap-3">
        {PROJECT_TYPES.map(({ type, icon, desc }) => (
          <button
            key={type}
            onClick={() => onSelect(type)}
            className="flex flex-col items-start gap-2 rounded-2xl border border-brand-100 bg-white p-4 text-left transition hover:border-brand-700 hover:bg-brand-25 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-900 dark:hover:border-brand-300 dark:hover:bg-slate-800"
          >
            <span className="text-2xl leading-none">{icon}</span>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{type}</p>
              <p className="mt-0.5 text-xs text-slate-400">{desc}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function KnowledgeField({ label, k, placeholder, fieldType, options, required: isRequired, stretch,
  value, unitRows, voiceSupported, isRecording, projectType,
  onChangeText, onChangeDate, onVoiceToggle,
  onUnitRow, onUnitAdd, onUnitRemove,
}: {
  label: string; k: keyof ProjectAssessment;
  placeholder?: string; fieldType?: "text" | "date" | "dropdown" | "textarea" | "unitTable";
  options?: string[]; required?: boolean; stretch?: boolean;
  value: string; unitRows: UnitRow[]; voiceSupported: boolean; isRecording: boolean;
  projectType?: ProjectType;
  onChangeText: (k: keyof ProjectAssessment, v: string) => void;
  onChangeDate: (k: keyof ProjectAssessment, v: string) => void;
  onVoiceToggle: (k: keyof ProjectAssessment) => void;
  onUnitRow: (idx: number, patch: Partial<UnitRow>) => void;
  onUnitAdd: () => void;
  onUnitRemove: (idx: number) => void;
}) {
  const isVoiceField = fieldType === "textarea" && voiceSupported;
  return (
    <div className={stretch ? "flex h-full flex-col" : ""}>
      <div className="mb-1.5 flex items-center justify-between">
        <span className={labelCls}>
          {label}{isRequired && <span className="ml-0.5 text-rose-400">*</span>}
        </span>
        {isVoiceField && (
          <button
            type="button"
            onClick={() => onVoiceToggle(k)}
            className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold transition ${
              isRecording
                ? "animate-pulse bg-rose-100 text-rose-600 hover:bg-rose-200 dark:bg-rose-950 dark:text-rose-300"
                : "bg-brand-50 text-brand-700 hover:bg-brand-100 dark:bg-brand-900 dark:text-brand-300"
            }`}
          >
            {isRecording
              ? <><MicOff className="h-3 w-3" /> Stop</>
              : <Mic className="h-3 w-3" />
            }
          </button>
        )}
      </div>
      {fieldType === "unitTable" ? (
        <UnitTableEditor rows={unitRows} onRow={onUnitRow} onAdd={onUnitAdd} onRemove={onUnitRemove} projectType={projectType} />
      ) : fieldType === "dropdown" && options ? (
        <select value={value} onChange={e => onChangeText(k, e.target.value)}
          className={`${inputCls} bg-white dark:bg-slate-900`}>
          <option value="">— Select —</option>
          {options.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : fieldType === "textarea" ? (
        <textarea rows={3} value={value} onChange={e => onChangeText(k, e.target.value)} placeholder={placeholder}
          className={`${inputCls} resize-none${stretch ? " flex-1" : ""}${isRecording ? " ring-2 ring-rose-300 dark:ring-rose-700" : ""}`} />
      ) : fieldType === "date" ? (
        <DatePicker value={value} onChange={v => onChangeDate(k, v)} />
      ) : (
        <input type="text" value={value} onChange={e => onChangeText(k, e.target.value)} placeholder={placeholder} className={inputCls} />
      )}
    </div>
  );
}

export function KnowledgeTaskForm({ date, onDone, fieldCfg, projectType }: { date: string; onDone: () => void; fieldCfg?: KnowledgeFieldConfig[]; projectType: ProjectType }) {
  const { employeeId: ME_ID, employeeName: ME_NAME } = useIdentity();
  const startedAt = useRef(Date.now());
  const [form, setForm] = useState<ProjectAssessment>({ ...EMPTY_ASSESSMENT, salesName: ME_NAME, date, projectType });
  const [voiceLang, setVoiceLang] = useState<"ar" | "en">("ar");
  const [recordingField, setRecordingField] = useState<keyof ProjectAssessment | null>(null);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const recognitionRef = useRef<ISpeechRecognition | null>(null);

  useEffect(() => {
    setVoiceSupported(!!(window.SpeechRecognition || window.webkitSpeechRecognition));
  }, []);

  function setField(key: keyof ProjectAssessment, val: string) {
    setForm(prev => ({ ...prev, [key]: val }));
  }

  function setUnitRow(idx: number, patch: Partial<UnitRow>) {
    setForm(prev => {
      const rows = [...(prev.unitTable ?? [])];
      rows[idx] = { ...rows[idx], ...patch };
      return { ...prev, unitTable: rows };
    });
  }

  function addUnitRow() {
    setForm(prev => ({ ...prev, unitTable: [...(prev.unitTable ?? []), emptyUnitRow()] }));
  }

  function removeUnitRow(idx: number) {
    setForm(prev => {
      const rows = (prev.unitTable ?? []).filter((_, i) => i !== idx);
      return { ...prev, unitTable: rows.length ? rows : [emptyUnitRow()] };
    });
  }

  function startVoice(key: keyof ProjectAssessment) {
    if (recordingField) { recognitionRef.current?.stop(); }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const rec: ISpeechRecognition = new SR();
    rec.lang = voiceLang === "ar" ? "ar-EG" : "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    const prefix = (typeof form[key] === "string" ? (form[key] as string) : "").trim();
    let final = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t + " "; else interim = t;
      }
      const appended = (prefix ? prefix + " " : "") + (final + interim).trimStart();
      setForm(prev => ({ ...prev, [key]: appended.trimEnd() }));
    };
    rec.onerror = () => setRecordingField(null);
    rec.onend = () => setRecordingField(null);
    rec.start();
    recognitionRef.current = rec;
    setRecordingField(key);
  }

  function stopVoice() {
    recognitionRef.current?.stop();
    setRecordingField(null);
  }

  function handleSubmit() {
    const data: KnowledgeTaskData = { assessment: form };
    addDailyTask({ employeeId: ME_ID, employeeName: ME_NAME, date, taskType: "knowledge", data, durationSeconds: Math.round((Date.now() - startedAt.current) / 1000) });
    onDone();
  }

  function fieldProps(f: { key: keyof ProjectAssessment; labelEn: string; fieldType?: "text" | "date" | "dropdown" | "textarea" | "unitTable"; options?: string[]; required?: boolean }) {
    return {
      k: f.key,
      label: f.labelEn,
      fieldType: f.fieldType,
      options: f.options,
      required: f.required,
      value: typeof form[f.key] === "string" ? (form[f.key] as string) : "",
      unitRows: form.unitTable ?? [],
      voiceSupported,
      isRecording: recordingField === f.key,
      projectType,
      onChangeText: setField,
      onChangeDate: setField,
      onVoiceToggle: (k: keyof ProjectAssessment) => recordingField === k ? stopVoice() : startVoice(k),
      onUnitRow: setUnitRow,
      onUnitAdd: addUnitRow,
      onUnitRemove: removeUnitRow,
    };
  }

  const residentialHidden: (keyof ProjectAssessment)[] = ["managementAndOperations", "termsOfContract"];

  // 6-section grouping — keys in display order
  const SECTIONS: { title: string; keys: string[] }[] = [
    { title: "Project",         keys: ["projectName", "companyName", "previousWork"] },
    { title: "Location & Size", keys: ["location", "projectArea"] },
    { title: "Units & Prices",  keys: ["projectDetails", "unitTable", "paymentPlan"] },
    { title: "Delivery",        keys: ["finishingType", "construction", "deliveryDate"] },
    { title: "Operations",      keys: ["maintenance", "investorType", "managementAndOperations", "termsOfContract"] },
    { title: "Assessment",      keys: ["sellingPoints", "weaknessPoints", "additionalNotes"] },
  ];

  function renderSection(sectionKeys: string[]) {
    const fields = (fieldCfg ?? []).filter(
      f => f.enabled
        && sectionKeys.includes(f.key)
        && !(projectType === "Residential" && residentialHidden.includes(f.key as keyof ProjectAssessment))
    ).sort((a, b) => sectionKeys.indexOf(a.key) - sectionKeys.indexOf(b.key));

    const cells: React.ReactNode[] = [];
    let i = 0;
    while (i < fields.length) {
      const f = fields[i];
      if (f.layout === "full") {
        cells.push(<div key={f.key} className="sm:col-span-2"><KnowledgeField {...fieldProps(f)} /></div>);
      } else if (f.layout !== "right" && fields[i + 1]?.layout === "right") {
        i++;
        const rightGroup = [fields[i]];
        while (i + 1 < fields.length && fields[i + 1].layout === "right") { i++; rightGroup.push(fields[i]); }
        cells.push(
          <div key={f.key + "-flex-pair"} className="flex gap-3 sm:col-span-2">
            <div className="flex flex-1 flex-col"><KnowledgeField {...fieldProps(f)} stretch /></div>
            <div className="flex flex-1 flex-col gap-2">{rightGroup.map(g => <KnowledgeField key={g.key} {...fieldProps(g)} />)}</div>
          </div>
        );
      } else {
        cells.push(<div key={f.key}><KnowledgeField {...fieldProps(f)} /></div>);
      }
      i++;
    }
    return cells;
  }

  return (
    <div className="space-y-5">
      {voiceSupported && (
        <div className="flex items-center gap-4 rounded-xl border border-brand-100 bg-brand-25 px-4 py-2.5 dark:border-slate-700 dark:bg-slate-800">
          <Mic className="h-3.5 w-3.5 shrink-0 text-brand-700 dark:text-brand-300" />
          <span className="text-xs text-slate-500 dark:text-slate-400">Voice language</span>
          {(["ar", "en"] as const).map(l => (
            <label key={l} className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <input type="radio" name="voiceLang" value={l} checked={voiceLang === l}
                onChange={() => { if (!recordingField) setVoiceLang(l); }}
                className="accent-brand-700" />
              {l === "ar" ? "العربية" : "English"}
            </label>
          ))}
          {recordingField && (
            <span className="ml-auto flex items-center gap-1.5 text-xs font-medium text-rose-500">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" /> Recording…
            </span>
          )}
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">Project Assessment</p>
        <span className="rounded-full bg-brand-50 px-3 py-0.5 text-xs font-semibold text-brand-700 dark:bg-brand-900 dark:text-brand-300">{projectType}</span>
      </div>

      {SECTIONS.map(section => {
        const cells = renderSection(section.keys);
        if (cells.length === 0) return null;
        return (
          <div key={section.title} className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-widest text-muted"><bdi>{section.title}</bdi></span>
              <div className="flex-1 border-t border-border" />
            </div>
            <div className="grid items-start gap-3 sm:grid-cols-2">{cells}</div>
          </div>
        );
      })}

      <div className="flex justify-end gap-3 border-t border-border pt-4">
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button onClick={handleSubmit}>
          <Check className="h-4 w-4" /> Mark Complete
        </Button>
      </div>
    </div>
  );
}
