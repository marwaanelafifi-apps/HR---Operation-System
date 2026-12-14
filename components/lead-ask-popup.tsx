"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Sparkles, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useIdentity } from "@/components/identity-context";
import {
  getPendingAskForEmployee,
  respondToAsk,
  onLeadAsksChanged,
  type LeadAsk,
} from "@/lib/lead-ask-store";

const SALES_ROLES = new Set(["Broker", "Marketeer"]);

export function LeadAskPopup() {
  const identity   = useIdentity();
  const router     = useRouter();
  const [ask, setAsk]           = useState<LeadAsk | null>(null);
  const [answered, setAnswered] = useState<"ready" | "not_ready" | null>(null);

  const isSales = SALES_ROLES.has(identity.employeeRole);

  useEffect(() => {
    if (!isSales) {
      setAsk(null); // clear any stale popup when switching to a non-sales identity
      return;
    }
    const check = () => setAsk(getPendingAskForEmployee(identity.employeeId));
    check();
    const unsub    = onLeadAsksChanged(check);
    const interval = setInterval(check, 5000);
    return () => { unsub(); clearInterval(interval); };
  }, [identity.employeeId, isSales]);

  function handleAnswer(ans: "ready" | "not_ready") {
    if (!ask) return;
    respondToAsk(ask.id, identity.employeeId, identity.employeeName, ans);
    setAnswered(ans);
    if (ans === "ready") {
      // Route broker to their leads list after a short confirmation delay
      setTimeout(() => { setAnswered(null); setAsk(null); router.push("/leads"); }, 2200);
    } else {
      setTimeout(() => { setAnswered(null); setAsk(null); }, 2800);
    }
  }

  if (!ask && !answered) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {answered ? (
          /* ── confirmation ── */
          <div className="flex flex-col items-center gap-3 p-10 text-center">
            {answered === "ready" ? (
              <>
                <div className="grid h-16 w-16 place-items-center rounded-full bg-emerald-100 dark:bg-emerald-900/30">
                  <CheckCircle2 className="h-9 w-9 text-emerald-500" />
                </div>
                <p className="text-lg font-bold text-slate-900 dark:text-white">You&apos;re Ready!</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Stand by — your manager will assign leads to you shortly.
                </p>
              </>
            ) : (
              <>
                <div className="grid h-16 w-16 place-items-center rounded-full bg-slate-100 dark:bg-slate-800">
                  <XCircle className="h-9 w-9 text-slate-400" />
                </div>
                <p className="text-lg font-bold text-slate-900 dark:text-white">Got it.</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No leads will be assigned to you right now.
                </p>
              </>
            )}
          </div>
        ) : (
          /* ── question ── */
          <>
            <div className="bg-gradient-to-br from-brand-700 to-brand-800 px-6 py-8 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white/15">
                <Sparkles className="h-7 w-7 text-white" />
              </div>
              <p className="mt-3 text-[11px] font-semibold uppercase tracking-widest text-brand-300">
                New Lead Opportunity
              </p>
              <h2 className="mt-1 text-xl font-bold text-white">Are you ready for new leads?</h2>
            </div>

            <div className="p-6">
              <p dir="auto" className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 text-center whitespace-pre-wrap">
                {ask!.message}
              </p>
              <p className="mt-2 text-xs text-center text-slate-400">
                From {ask!.createdByName} ·{" "}
                {new Date(ask!.createdAt).toLocaleTimeString("en", {
                  hour: "2-digit", minute: "2-digit", hour12: true,
                })}
              </p>

              <div className="mt-6 grid grid-cols-2 gap-3">
                <button
                  onClick={() => handleAnswer("not_ready")}
                  className="flex flex-col items-center gap-2 rounded-2xl border-2 border-slate-200 dark:border-slate-700 py-5 text-sm font-semibold text-slate-600 dark:text-slate-300 transition hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <XCircle className="h-7 w-7 text-slate-400" />
                  Not Ready
                </button>
                <button
                  onClick={() => handleAnswer("ready")}
                  className="flex flex-col items-center gap-2 rounded-2xl border-2 border-emerald-500 bg-emerald-500 py-5 text-sm font-semibold text-white transition hover:bg-emerald-600 hover:border-emerald-600"
                >
                  <CheckCircle2 className="h-7 w-7" />
                  Yes, Ready!
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
