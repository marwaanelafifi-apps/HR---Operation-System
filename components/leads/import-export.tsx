"use client";

import { useRef, useState } from "react";
import { Check, Download, Upload, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  LeadInterestType, LeadSource,
  LeadsIdentity,
  importLeads,
} from "@/lib/leads-store";
import { todayISO } from "@/lib/format";
import { downloadCsvTemplate, parseCsv } from "./helpers";

type CsvImportResult = {
  imported: number;
  failedRows: { rowNum: number; missing: string[] }[];
  duplicateRows: { rowNum: number; existingName: string }[];
};

export function CsvImportModal({ identity, onDone, onClose }: { identity: LeadsIdentity; onDone: () => void; onClose: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [result, setResult] = useState<CsvImportResult | null>(null);
  const [err, setErr] = useState("");

  function handleFile(file: File) {
    setErr(""); setRows([]); setResult(null);
    const reader = new FileReader();
    reader.onload = e => {
      const parsed = parseCsv(e.target?.result as string);
      if (!parsed.length) { setErr("No valid rows found."); return; }
      setRows(parsed);
    };
    reader.readAsText(file);
  }

  function confirmImport() {
    const leads = rows.map(r => ({
      clientName: (r["Client Name"] || "").trim(), clientNumber: (r["Client Number"] || "").trim(),
      interestType: (r["Interest Type"] || "Not Specified") as LeadInterestType,
      interestDetails: (r["Interest Details"] || "").trim(), budget: (r["Budget"] || "").trim(),
      source: (r["Source"] || "Other") as LeadSource, notes: (r["Notes"] || "").trim(),
      leadDate: r["Lead Date"] || todayISO(), channel: identity.team,
      submittedById: identity.employeeId, submittedByName: identity.employeeName,
    }));
    const failedRows: CsvImportResult["failedRows"] = [];
    const valid = leads.filter((l, i) => {
      const missing: string[] = [];
      if (!l.clientName) missing.push("Client Name");
      if (!l.clientNumber) missing.push("Client Number");
      if (missing.length > 0) { failedRows.push({ rowNum: i + 2, missing }); return false; }
      return true;
    });
    const { imported, duplicates } = importLeads(valid);
    setResult({ imported, failedRows, duplicateRows: duplicates });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-xl dark:bg-slate-900 max-h-[90vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 p-5 dark:border-slate-700">
          <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Import Leads from CSV</h2>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-700"><X className="h-4 w-4 text-slate-500" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          {result ? (
            <div className="flex flex-col items-center gap-4 py-8">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
                <Check className="h-7 w-7 text-emerald-600" />
              </div>
              <p className="text-center text-slate-700 dark:text-slate-200">
                <span className="text-xl font-bold text-emerald-600">{result.imported}</span> imported
                {(result.failedRows.length + result.duplicateRows.length) > 0 && (
                  <> · <span className="text-rose-500">{result.failedRows.length + result.duplicateRows.length} skipped</span></>
                )}
              </p>
              {result.failedRows.length > 0 && (
                <div className="w-full rounded-xl border border-rose-100 bg-rose-50 p-3 dark:border-rose-900/30 dark:bg-rose-900/10">
                  <p className="mb-2 text-xs font-semibold text-rose-600 dark:text-rose-400">Skipped — missing required fields:</p>
                  <div className="space-y-1">
                    {result.failedRows.map(fr => (
                      <p key={fr.rowNum} className="text-xs text-rose-600 dark:text-rose-400">
                        Row {fr.rowNum}: missing {fr.missing.join(", ")}
                      </p>
                    ))}
                  </div>
                </div>
              )}
              {result.duplicateRows.length > 0 && (
                <div className="w-full rounded-xl border border-amber-100 bg-amber-50 p-3 dark:border-amber-900/30 dark:bg-amber-900/10">
                  <p className="mb-2 text-xs font-semibold text-amber-700 dark:text-amber-400">Skipped — duplicate phone numbers:</p>
                  <div className="space-y-1">
                    {result.duplicateRows.map(dr => (
                      <p key={dr.rowNum} className="text-xs text-amber-700 dark:text-amber-400">
                        Row {dr.rowNum}: number already exists as &quot;{dr.existingName}&quot;
                      </p>
                    ))}
                  </div>
                </div>
              )}
              <Button onClick={() => { onDone(); onClose(); }} className="bg-brand-700 hover:bg-brand-800 text-white">Done</Button>
            </div>
          ) : (
            <>
              <div className="mb-4 flex items-center gap-3">
                <button onClick={downloadCsvTemplate} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">
                  <Download className="h-4 w-4" /> Download template
                </button>
                <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-sm text-white hover:bg-brand-800">
                  <Upload className="h-4 w-4" /> Choose CSV file
                </button>
                <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
              </div>
              {err && <p className="mb-3 text-sm text-rose-500">{err}</p>}
              {rows.length > 0 && (
                <>
                  <p className="mb-2 text-sm text-slate-500">{rows.length} row{rows.length !== 1 && "s"} found:</p>
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
                    <table className="min-w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800">
                        <tr>{["Client Name","Client Number","Interest Type","Budget","Source"].map(h => <th key={h} className="px-3 py-2 text-left font-medium text-slate-500 whitespace-nowrap">{h}</th>)}</tr>
                      </thead>
                      <tbody>{rows.slice(0, 10).map((r, i) => {
                        const missing = !r["Client Name"] || !r["Client Number"];
                        return (<tr key={i} className={cn("border-t border-slate-100 dark:border-slate-700", missing && "bg-rose-50 dark:bg-rose-900/20")}>
                          <td className="px-3 py-1.5">{r["Client Name"] || <span className="text-rose-400">missing</span>}</td>
                          <td className="px-3 py-1.5">{r["Client Number"] || <span className="text-rose-400">missing</span>}</td>
                          <td className="px-3 py-1.5">{r["Interest Type"] || "—"}</td>
                          <td className="px-3 py-1.5">{r["Budget"] || "—"}</td>
                          <td className="px-3 py-1.5">{r["Source"] || "—"}</td>
                        </tr>);
                      })}</tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </div>
        {!result && rows.length > 0 && (
          <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4 dark:border-slate-700">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={confirmImport} className="bg-brand-700 hover:bg-brand-800 text-white">Import {rows.length} leads</Button>
          </div>
        )}
      </div>
    </div>
  );
}
