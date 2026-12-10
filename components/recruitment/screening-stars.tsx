"use client";

import { useState } from "react";
import { setScreeningScore } from "@/lib/job-applications-store";

// ── CV Screening stars ───────────────────────────────────────────────────────

export function ScreeningStars({ appId, score, decision }: {
  appId: string;
  score?: number;
  decision?: "pass" | "hold" | "reject";
}) {
  const [hover, setHover] = useState(0);
  const DECISION_COLORS = { pass: "text-emerald-600", hold: "text-amber-500", reject: "text-rose-500" };
  const decisionLabel = decision ? { pass: "Pass", hold: "Hold", reject: "Reject" }[decision] : null;
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map(s => (
        <button
          key={s}
          type="button"
          onMouseEnter={() => setHover(s)}
          onMouseLeave={() => setHover(0)}
          onClick={() => {
            const dec: "pass" | "hold" | "reject" = s >= 4 ? "pass" : s >= 2 ? "hold" : "reject";
            setScreeningScore(appId, s, dec);
          }}
          className={`text-base leading-none transition ${(hover || score || 0) >= s ? "text-amber-400" : "text-slate-200 hover:text-amber-300"}`}
          title={`Rate ${s}/5`}
        >★</button>
      ))}
      {decisionLabel && (
        <span className={`ml-1 text-[10px] font-bold ${DECISION_COLORS[decision!]}`}>{decisionLabel}</span>
      )}
    </div>
  );
}
