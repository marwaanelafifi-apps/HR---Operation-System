"use client";

import { todayISO } from "@/lib/format";
import { useIdentity } from "@/components/identity-context";
import { useEffect, useState } from "react";
import { ArrowRight, Check, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DatePicker } from "@/components/ui/date-picker";
import { addLetter, loadHRRequests, onHRRequestsChanged, type LetterRequest } from "@/lib/hr-requests-store";

type FormState = "idle" | "submitted";


function FormField({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
        {label}{required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>
      <span className="block [&>input]:w-full [&>input]:rounded-xl [&>input]:border [&>input]:border-brand-100 [&>input]:bg-transparent [&>input]:px-3.5 [&>input]:py-2.5 [&>input]:text-sm [&>input]:outline-none [&>input]:transition [&>input]:focus:border-brand-700 [&>select]:w-full [&>select]:rounded-xl [&>select]:border [&>select]:border-brand-100 [&>select]:bg-transparent [&>select]:px-3.5 [&>select]:py-2.5 [&>select]:text-sm [&>select]:outline-none [&>select]:transition [&>select]:focus:border-brand-700 [&>textarea]:w-full [&>textarea]:rounded-xl [&>textarea]:border [&>textarea]:border-brand-100 [&>textarea]:bg-transparent [&>textarea]:px-3.5 [&>textarea]:py-2.5 [&>textarea]:text-sm [&>textarea]:outline-none [&>textarea]:transition [&>textarea]:focus:border-brand-700 dark:[&>input]:border-slate-700 dark:[&>select]:border-slate-700 dark:[&>textarea]:border-slate-700">
        {children}
      </span>
    </label>
  );
}

function StatusBadge({ status }: { status: "pending" | "approved" | "rejected" }) {
  const map = { pending: { tone: "warning" as const, label: "Pending" }, approved: { tone: "success" as const, label: "Approved" }, rejected: { tone: "danger" as const, label: "Rejected" } };
  return <Badge tone={map[status].tone}>{map[status].label}</Badge>;
}

export function HRLetterRequestForm() {
  const { employeeName } = useIdentity();
  const today = todayISO();
  const [state, setState] = useState<FormState>("idle");
  const [records, setRecords] = useState<LetterRequest[]>([]);
  const [form, setForm] = useState({ addressedTo: "", purpose: "", neededBy: "" });

  useEffect(() => {
    const refresh = () => setRecords(loadHRRequests().letters.filter(r => r.employeeName === employeeName));
    refresh();
    return onHRRequestsChanged(refresh);
  }, [employeeName]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addLetter({ employeeName, addressedTo: form.addressedTo.trim(), purpose: form.purpose.trim(), neededBy: form.neededBy });
    setState("submitted");
  };

  if (state === "submitted") {
    return (
      <div className="rounded-3xl border border-brand-100 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-50 dark:bg-brand-800">
          <Check className="h-7 w-7 text-brand-700 dark:text-brand-300" />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-slate-950 dark:text-white">Letter request submitted</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Your HR letter request is pending approval.
        </p>
        <Button className="mt-6 bg-brand-700 text-white hover:bg-brand-800" onClick={() => { setState("idle"); setForm({ addressedTo: "", purpose: "", neededBy: "" }); }}>
          Submit another
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="rounded-3xl border border-brand-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-brand-100 px-6 py-5 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">New HR letter request</h2>
          <p className="mt-1 text-sm text-slate-500">Request an official HR document or certificate from the company.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <FormField label="Employee name" required>
            <input type="text" value={employeeName} readOnly className="cursor-not-allowed opacity-60" />
          </FormField>

          <FormField label="Addressed to" required>
            <input required type="text" value={form.addressedTo} onChange={e => setForm(f => ({ ...f, addressedTo: e.target.value }))} placeholder="e.g. Embassy of Germany, ABC Bank…" />
          </FormField>

          <FormField label="Purpose / reason" required>
            <textarea required rows={3} value={form.purpose} onChange={e => setForm(f => ({ ...f, purpose: e.target.value }))} placeholder="e.g. Required for visa application." className="resize-none" />
          </FormField>

          <FormField label="Needed by" required>
            <DatePicker required value={form.neededBy} min={today} onChange={v => setForm(f => ({ ...f, neededBy: v }))} />
          </FormField>

          <div className="flex justify-end pt-1">
            <Button type="submit" disabled={!form.addressedTo || !form.purpose || !form.neededBy} className="bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-60">
              Submit request <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </form>
      </div>

      <div className="rounded-3xl border border-brand-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-brand-100 px-5 py-4 dark:border-slate-800">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-white">
            <FileText className="h-4 w-4 text-brand-700" /> My letter requests
          </h3>
        </div>
        <div className="divide-y divide-brand-100 dark:divide-slate-800">
          {records.length === 0 ? (
            <p className="px-5 py-6 text-center text-sm text-slate-400">No requests yet.</p>
          ) : (
            [...records].reverse().map(r => (
              <div key={r.id} className="flex items-start gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">HR Letter</p>
                  {r.addressedTo && <p className="text-xs text-slate-500">To: {r.addressedTo}</p>}
                  <p className="mt-0.5 text-xs text-slate-400 line-clamp-1">{r.purpose}</p>
                </div>
                <StatusBadge status={r.status} />
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
