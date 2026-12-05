"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft, Search, CheckCircle2, Clock, Calendar,
  ClipboardList, Award, XCircle, Loader2,
} from "lucide-react";
import { loadApplications, type ApplicationStatus } from "@/lib/job-applications-store";

// Candidate-safe status descriptions — no internal notes, interviewer names, or rejection reasons
const STATUS_INFO: Record<ApplicationStatus, {
  label: string;
  desc: string;
  icon: React.ElementType;
  color: string;
  bg: string;
  border: string;
  step: number;
}> = {
  "New": {
    label: "Application received",
    desc: "Your application has been received. Our team will review it shortly.",
    icon: CheckCircle2,
    color: "text-blue-700",
    bg: "bg-blue-50",
    border: "border-blue-100",
    step: 1,
  },
  "Under Review": {
    label: "Under review",
    desc: "Our team is reviewing your application. We'll be in touch soon.",
    icon: Clock,
    color: "text-amber-700",
    bg: "bg-amber-50",
    border: "border-amber-100",
    step: 2,
  },
  "Interview Scheduled": {
    label: "Interview arranged",
    desc: "An interview has been scheduled. Please check your messages for details and confirmation.",
    icon: Calendar,
    color: "text-teal-700",
    bg: "bg-teal-50",
    border: "border-teal-100",
    step: 3,
  },
  "Interview Done": {
    label: "Interview completed",
    desc: "Your interview is complete. We are in the process of making a decision.",
    icon: ClipboardList,
    color: "text-purple-700",
    bg: "bg-purple-50",
    border: "border-purple-100",
    step: 4,
  },
  "Second Interview": {
    label: "Additional interview arranged",
    desc: "You've been selected for a follow-up interview. Please check your messages for scheduling details.",
    icon: Calendar,
    color: "text-teal-700",
    bg: "bg-teal-50",
    border: "border-teal-100",
    step: 3,
  },
  "Exam Scheduled": {
    label: "Assessment scheduled",
    desc: "An online assessment has been arranged for you. Please check your messages for the link and instructions.",
    icon: ClipboardList,
    color: "text-indigo-700",
    bg: "bg-indigo-50",
    border: "border-indigo-100",
    step: 3,
  },
  "Accepted": {
    label: "Offer extended — congratulations!",
    desc: "We are pleased to offer you a position. Our team will be in touch with the full details.",
    icon: Award,
    color: "text-emerald-700",
    bg: "bg-emerald-50",
    border: "border-emerald-100",
    step: 5,
  },
  "Rejected": {
    label: "Application not progressing",
    desc: "Thank you for your interest in our company. After careful consideration, we have decided to move forward with other candidates at this time.",
    icon: XCircle,
    color: "text-slate-600",
    bg: "bg-slate-50",
    border: "border-slate-200",
    step: 5,
  },
};

const STEPS = [
  { step: 1, label: "Received" },
  { step: 2, label: "Under review" },
  { step: 3, label: "Interview / Assessment" },
  { step: 4, label: "Decision pending" },
  { step: 5, label: "Final decision" },
];

function refFromId(id: string): string {
  return id.slice(-8).toUpperCase();
}

export default function ApplicationStatusPage() {
  return <Suspense><StatusPageInner /></Suspense>;
}

function StatusPageInner() {
  const searchParams = useSearchParams();
  const autoRef = searchParams.get("ref") ?? "";
  const [query, setQuery] = useState(autoRef);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [match, setMatch] = useState<{ name: string; jobTitle: string; ref: string; status: ApplicationStatus; submittedAt?: string } | null | "not_found">(null);
  const didAutoSearch = useRef(false);

  useEffect(() => {
    if (autoRef && !didAutoSearch.current) {
      didAutoSearch.current = true;
      runSearch(autoRef);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRef]);

  function runSearch(q: string) {
    if (!q.trim()) return;
    setLoading(true);
    setSearched(true);
    setTimeout(() => {
      try {
        const apps = loadApplications();
        const qLower = q.trim().toLowerCase();
        const found = apps.find(a =>
          refFromId(a.id) === q.trim().toUpperCase() ||
          a.id === q.trim() ||
          a.email?.toLowerCase() === qLower
        );
        setMatch(found
          ? { name: found.fullName, jobTitle: found.jobTitle, ref: refFromId(found.id), status: found.status, submittedAt: found.submittedAt }
          : "not_found"
        );
      } catch { setMatch("not_found"); }
      setLoading(false);
    }, 400);
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    runSearch(query);
  }

  const info = match && match !== "not_found" ? STATUS_INFO[match.status] : null;
  const StatusIcon = info?.icon ?? Clock;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F5F8F7] px-4 py-12">
      <div className="w-full max-w-md">
        {/* Card */}
        <div className="rounded-3xl bg-white shadow-2xl shadow-slate-200 overflow-hidden">
          {/* Header */}
          <div className="bg-[#0B4F4B] px-8 py-8 flex flex-col items-center gap-4">
            <Image src="/Logo.png" alt="OpsHub" width={48} height={48} className="rounded-2xl" />
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8FD4C6]">OpsHub</p>
              <h1 className="mt-0.5 text-lg font-bold text-white">Check application status</h1>
              <p className="mt-1 text-xs text-[#8FD4C6]">Enter your reference number or email address</p>
            </div>
          </div>

          <div className="px-8 py-8">
            {/* Search form */}
            <form onSubmit={handleSearch} className="flex gap-2">
              <input
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Reference (e.g. A1B2C3D4) or email"
                className="flex-1 rounded-xl border border-[#DCE9E6] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-[#0B4F4B] focus:ring-2 focus:ring-[#0B4F4B]/20"
              />
              <button
                type="submit"
                disabled={!query.trim() || loading}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#0B4F4B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#063C39] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              </button>
            </form>

            {/* Result */}
            {searched && !loading && (
              <div className="mt-6">
                {match === "not_found" && (
                  <div className="rounded-xl bg-rose-50 border border-rose-100 p-4 text-center">
                    <p className="text-sm font-semibold text-rose-700">Application not found</p>
                    <p className="mt-1 text-xs text-rose-600">
                      No application matched that reference or email. Please double-check and try again.
                    </p>
                  </div>
                )}

                {match && match !== "not_found" && info && (
                  <div className="space-y-5">
                    {/* Applicant info */}
                    <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
                      <p className="text-sm font-semibold text-slate-900">{match.name}</p>
                      <p className="text-xs text-slate-500">{match.jobTitle}</p>
                      <p className="mt-1 text-[11px] text-slate-400">Ref: {match.ref}{match.submittedAt ? ` · Applied ${new Date(match.submittedAt).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })}` : ""}</p>
                    </div>

                    {/* Progress steps */}
                    <div className="flex items-center gap-0">
                      {STEPS.map((s, i) => {
                        const done = info.step > s.step;
                        const active = info.step === s.step;
                        const isLast = s.step === 5;
                        const isRejected = match.status === "Rejected";
                        return (
                          <div key={s.step} className="flex items-center flex-1">
                            <div className="flex flex-col items-center gap-1 flex-1">
                              <div className={`h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-colors ${
                                isLast && isRejected && active ? "bg-slate-200 text-slate-500" :
                                active ? "bg-[#0B4F4B] text-white" :
                                done ? "bg-emerald-500 text-white" :
                                "bg-slate-100 text-slate-400"
                              }`}>
                                {done ? "✓" : s.step}
                              </div>
                              <span className="text-[9px] text-slate-400 text-center leading-tight w-10">{s.label}</span>
                            </div>
                            {i < STEPS.length - 1 && (
                              <div className={`h-0.5 flex-1 -mt-4 mx-0.5 ${done ? "bg-emerald-400" : "bg-slate-100"}`} />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Status card */}
                    <div className={`rounded-xl border p-4 ${info.bg} ${info.border}`}>
                      <div className="flex items-start gap-3">
                        <StatusIcon className={`mt-0.5 h-5 w-5 shrink-0 ${info.color}`} />
                        <div>
                          <p className={`text-sm font-semibold ${info.color}`}>{info.label}</p>
                          <p className="mt-1 text-xs text-slate-600">{info.desc}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Footer note */}
            <p className="mt-6 text-center text-[11px] text-slate-400">
              Your reference number was shown when you submitted your application.
              {" "}If you need help, contact our HR team directly.
            </p>
          </div>
        </div>

        <div className="mt-4 text-center">
          <Link href="/apply" className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-700 transition">
            <ArrowLeft className="h-3.5 w-3.5" /> Apply for a position
          </Link>
        </div>
      </div>
    </div>
  );
}
