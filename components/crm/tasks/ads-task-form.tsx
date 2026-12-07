"use client";

import { useRef, useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  addDailyTask, detectSocialPlatform, isValidSocialUrl,
  type AdsTaskData,
} from "@/lib/crm-store";
import { useIdentity } from "@/components/identity-context";
import { inputCls, labelCls } from "./task-form-styles";

export function AdsTaskForm({ date, onDone, linkCount = 3 }: { date: string; onDone: () => void; linkCount?: number }) {
  const { employeeId: ME_ID, employeeName: ME_NAME } = useIdentity();
  const [urls, setUrls] = useState(() => Array(linkCount).fill(""));
  const startedAt = useRef(Date.now());

  const platforms = urls.map(u => detectSocialPlatform(u));
  const valids = urls.map(u => isValidSocialUrl(u));

  const isDuplicate = urls.map((u, i) =>
    valids[i] && urls.some((other, j) => j !== i && other === u && valids[j])
  );

  const linkOk = urls.map((_, i) => valids[i] && !isDuplicate[i]);
  const canSubmit = linkOk.every(Boolean);

  function setUrl(i: number, v: string) {
    setUrls(prev => prev.map((u, idx) => idx === i ? v : u));
  }

  function handleSubmit() {
    if (!canSubmit) return;
    const data: AdsTaskData = {
      urls,
      confirmedToday: true,
      platform: platforms.filter(Boolean) as string[],
    };
    addDailyTask({ employeeId: ME_ID, employeeName: ME_NAME, date, taskType: "ads", data, durationSeconds: Math.round((Date.now() - startedAt.current) / 1000) });
    onDone();
  }

  const todayFormatted = new Date(`${date}T00:00`).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", year: "numeric" });

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Submit {linkCount} social media posts from <b>today ({todayFormatted})</b>. Each link must be unique. Post date will be verified automatically by the server.
      </p>
      {Array.from({ length: linkCount }, (_, i) => i).map(i => {
        const ok = linkOk[i];
        const hasError = !!urls[i] && (!valids[i] || isDuplicate[i]);
        return (
          <div key={i} className={`rounded-2xl border p-4 transition ${ok ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40" : hasError ? "border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40" : "border-brand-100 bg-brand-25 dark:border-slate-700 dark:bg-slate-800"}`}>
            <div className="mb-3 flex items-center justify-between">
              <p className={labelCls + " mb-0"}>Link {i + 1}</p>
              {ok && (
                <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <Check className="h-3 w-3" /> {platforms[i]}
                </span>
              )}
            </div>
            <input
              type="url"
              placeholder="https://instagram.com/p/... or tiktok.com/..."
              value={urls[i]}
              onChange={e => setUrl(i, e.target.value)}
              className={inputCls}
            />
            {urls[i] && !valids[i] && (
              <p className="mt-1.5 text-xs text-rose-500">Not a recognised social media URL (Facebook, Instagram, TikTok, Snapchat, WhatsApp, etc.)</p>
            )}
            {valids[i] && isDuplicate[i] && (
              <p className="mt-1.5 text-xs text-rose-500">This link is already used in another slot — each link must be unique.</p>
            )}
          </div>
        );
      })}
      <div className="flex justify-end gap-3 border-t border-border pt-4">
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button onClick={handleSubmit} disabled={!canSubmit}>
          <Check className="h-4 w-4" /> Mark Complete
        </Button>
      </div>
    </div>
  );
}
