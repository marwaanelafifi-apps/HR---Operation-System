"use client";

import { use, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import {
  AlertTriangle, CheckCircle2, Clock, FileText, Loader2, Lock, Maximize, PlayCircle, Repeat, Send, ShieldCheck,
} from "lucide-react";
import { friendlyDate, timeLabel } from "@/lib/format";
import {
  getExamByToken, verifyExamCandidate, startExam, submitExamAnswers,
  recordExamViolation, saveExamDraft, activeViolationCount, examAllowedExits, examLockEnabled,
  type Exam, type ExamViolationType, type JobApplication,
} from "@/lib/job-applications-store";

type Stage = "loading" | "invalid" | "verify" | "rules" | "exam" | "submitted" | "already" | "locked";

function enterFullscreen() {
  document.documentElement.requestFullscreen?.().catch(() => {});
}

function exitFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}

export default function ExamPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);

  const [stage, setStage] = useState<Stage>("loading");
  const [app, setApp] = useState<JobApplication | null>(null);
  const [exam, setExam] = useState<Exam | null>(null);
  const [verifyInput, setVerifyInput] = useState("");
  const [verifyError, setVerifyError] = useState("");
  const [answers, setAnswers] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [warningOpen, setWarningOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const answersRef = useRef<string[]>([]);
  const lastViolationRef = useRef(0);
  const resumeCheckedRef = useRef(false);
  const fullscreenActiveRef = useRef(false);
  answersRef.current = answers;

  const report = useCallback((type: ExamViolationType) => {
    // One exit usually fires several events (blur + visibilitychange); count it once.
    const now = Date.now();
    if (now - lastViolationRef.current < 2000) return;
    lastViolationRef.current = now;
    const updated = recordExamViolation(token, type, answersRef.current);
    if (!updated) return;
    setExam(updated);
    if (updated.lockedAt) {
      exitFullscreen();
      setWarningOpen(false);
      setStage("locked");
    } else {
      setWarningOpen(true);
    }
  }, [token]);

  useEffect(() => {
    const result = getExamByToken(token);
    if (!result) { setStage("invalid"); return; }
    setApp(result.app);
    setExam(result.exam);
    if (result.exam.lockedAt) { setStage("locked"); return; }
    if (result.exam.candidateSubmittedAt) { setStage("already"); return; }
    if (result.exam.candidateStartedAt) {
      setAnswers(result.exam.questions.map(q => q.answer ?? ""));
      answersRef.current = result.exam.questions.map(q => q.answer ?? "");
      setStage("exam");
      // Coming back to an exam that was already running means the candidate left the page.
      // Exception: the first mount in a tab after a manager unlock is a legitimate resume.
      if (!resumeCheckedRef.current) {
        resumeCheckedRef.current = true;
        const sessionKey = `opshub_exam_seen_${token}`;
        const alreadyInThisTab = typeof window !== "undefined" && window.sessionStorage?.getItem(sessionKey);
        const unlockedAfterLastViolation = result.exam.unlockedAt
          && (!result.exam.violations?.length
            || new Date(result.exam.unlockedAt) > new Date(result.exam.violations[result.exam.violations.length - 1].at));
        if (!alreadyInThisTab && unlockedAfterLastViolation) {
          // Legitimate return after an unlock — no violation.
        } else {
          report("reload");
        }
        try { window.sessionStorage?.setItem(sessionKey, "1"); } catch {}
      }
      return;
    }
    setStage("verify");
  }, [token, report]);

  // Proctoring listeners — active only while the exam is on screen.
  useEffect(() => {
    if (stage !== "exam") return;

    const onVisibility = () => { if (document.hidden) report("left_page"); };
    const onBlur = () => report("window_blur");
    const onFullscreen = () => {
      setIsFullscreen(!!document.fullscreenElement);
      if (document.fullscreenElement) { fullscreenActiveRef.current = true; return; }
      if (fullscreenActiveRef.current) { fullscreenActiveRef.current = false; report("fullscreen_exit"); }
    };
    const blockClipboard = (e: Event) => {
      e.preventDefault();
      setNotice("Copy, paste and right-click are disabled during this exam.");
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    for (const t of ["copy", "cut", "paste", "contextmenu"]) document.addEventListener(t, blockClipboard);
    window.addEventListener("beforeunload", onBeforeUnload);
    setCanFullscreen(!!document.documentElement.requestFullscreen);
    setIsFullscreen(!!document.fullscreenElement);
    if (document.fullscreenElement) fullscreenActiveRef.current = true;

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
      for (const t of ["copy", "cut", "paste", "contextmenu"]) document.removeEventListener(t, blockClipboard);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [stage, report]);

  // Autosave answers so a lock or reload never loses work.
  useEffect(() => {
    if (stage !== "exam") return;
    const t = setTimeout(() => saveExamDraft(token, answers), 600);
    return () => clearTimeout(t);
  }, [answers, stage, token]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 2500);
    return () => clearTimeout(t);
  }, [notice]);

  const handleVerify = useCallback(() => {
    if (!verifyInput.trim()) { setVerifyError("Please enter your email or phone number"); return; }
    if (!verifyExamCandidate(token, verifyInput)) {
      setVerifyError("The email or phone number does not match our records. Please use the same one from your application.");
      return;
    }
    setStage("rules");
  }, [token, verifyInput]);

  const handleStart = useCallback(() => {
    startExam(token);
    const result = getExamByToken(token);
    if (result) {
      setExam(result.exam);
      setAnswers(result.exam.questions.map(q => q.answer ?? ""));
    }
    try { window.sessionStorage?.setItem(`opshub_exam_seen_${token}`, "1"); } catch {}
    enterFullscreen();
    setStage("exam");
  }, [token]);

  const handleSubmit = useCallback(() => {
    if (!exam) return;
    const unanswered = answers.filter(a => !a.trim()).length;
    if (unanswered > 0) { setSubmitError(`Please answer all ${exam.questions.length} question(s). ${unanswered} remaining.`); return; }
    setSubmitting(true);
    submitExamAnswers(token, answers);
    exitFullscreen();
    setStage("submitted");
    setSubmitting(false);
  }, [token, exam, answers]);

  const cardClass = "mx-auto w-full max-w-2xl rounded-2xl bg-white p-6 shadow-sm sm:p-8";
  const inputClass = "w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20";

  const lockOn = exam ? examLockEnabled(exam) : true;
  const allowed = exam ? examAllowedExits(exam) : 1;
  const used = exam ? activeViolationCount(exam) : 0;
  const remaining = Math.max(0, allowed - used);

  if (stage === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-brand-700" />
      </div>
    );
  }

  if (stage === "invalid" || stage === "already" || stage === "submitted" || stage === "locked") {
    const content = {
      invalid: { icon: <AlertTriangle className="mx-auto mb-4 h-12 w-12 text-amber-500" />, title: "Invalid Exam Link", body: ["This exam link is invalid or has expired.", "Please contact the hiring team for assistance."] },
      already: { icon: <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-emerald-500" />, title: "Exam Already Submitted", body: ["You have already submitted your answers for this exam.", "The hiring team will review your submission and get back to you."] },
      submitted: { icon: <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-emerald-500" />, title: "Exam Submitted Successfully!", body: ["Thank you for completing the exam.", "Our team will review your answers and contact you with the results."] },
      locked: { icon: <Lock className="mx-auto mb-4 h-12 w-12 text-rose-500" />, title: "Exam Locked", body: [`You left the exam page more than the allowed ${allowed} time${allowed === 1 ? "" : "s"}, so the exam was locked and your answers up to that point were submitted automatically.`, "If this happened by mistake, please contact the hiring team."] },
    }[stage];
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className={cardClass + " text-center"}>
          {content.icon}
          <h1 className="mb-2 text-xl font-bold text-slate-800">{content.title}</h1>
          {content.body.map((line, i) => (
            <p key={i} className="text-sm leading-6 text-slate-500">{line}</p>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 py-8 px-4">
      {/* Header */}
      <div className="mx-auto mb-6 flex max-w-[720px] items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          {logoError ? (
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-brand-700 text-sm font-bold text-white" aria-label="OpsHub">OH</div>
          ) : (
            <Image src="/Logo.png" alt="OpsHub" width={44} height={44} className="rounded-lg" onError={() => setLogoError(true)} />
          )}
          <div>
            <h1 className="text-base font-semibold text-slate-900">OpsHub Assessment</h1>
            <p className="text-xs text-slate-500">Candidate Exam Portal</p>
          </div>
        </div>
        {app?.fullName && (
          <div className="hidden text-right sm:block">
            <p className="text-[11px] uppercase tracking-wider text-slate-400">Candidate</p>
            <p className="text-sm font-medium text-slate-700">{app.fullName}</p>
          </div>
        )}
      </div>

      {stage === "verify" && (
        <div className={cardClass}>
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-700/10">
              <Lock className="h-7 w-7 text-brand-700" />
            </div>
            <h2 className="mb-1 text-xl font-bold text-slate-800">Identity Verification</h2>
            <p className="text-sm text-slate-500">Please verify your identity to access the exam.</p>
          </div>

          {exam && (
            <div className="mb-6 rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Exam</p>
              <p className="mt-1 text-sm font-bold text-slate-800">{exam.title}</p>
              <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
                <Clock className="h-3.5 w-3.5" />
                Scheduled: {new Date(exam.scheduledAt).toLocaleDateString()} at {new Date(exam.scheduledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </div>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="verify-input" className="mb-1.5 block text-xs font-semibold text-slate-600">Email or Phone Number</label>
              <input
                id="verify-input"
                className={inputClass}
                value={verifyInput}
                onChange={e => { setVerifyInput(e.target.value); setVerifyError(""); }}
                onKeyDown={e => e.key === "Enter" && handleVerify()}
                placeholder="Enter the email or phone from your application"
              />
              {verifyError && <p className="mt-1.5 text-xs font-medium text-red-500">{verifyError}</p>}
            </div>
            <button
              onClick={handleVerify}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 py-3 text-sm font-semibold text-white transition hover:bg-brand-700/90"
            >
              <CheckCircle2 className="h-4 w-4" /> Verify
            </button>
          </div>

          <p className="mt-4 text-center text-[11px] text-slate-400">
            Use the same email or phone number you used in your job application.
          </p>
        </div>
      )}

      {stage === "rules" && exam && (
        <div className="mx-auto max-w-[720px] space-y-5">
          {/* Exam summary card */}
          <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">Examination</p>
            <h2 className="mt-1 text-2xl font-semibold leading-tight text-slate-900">{exam.title}</h2>
            <p className="mt-1 text-[15px] text-slate-500">Please review the information below before beginning.</p>

            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-6 sm:grid-cols-4">
              <SummaryItem icon={<FileText className="h-4 w-4" />} label="Questions" value={`${exam.questions.length}`} />
              {exam.scheduledAt && (
                <SummaryItem icon={<Clock className="h-4 w-4" />} label="Scheduled" value={`${friendlyDate(exam.scheduledAt.slice(0, 10))} · ${timeLabel(new Date(exam.scheduledAt).toTimeString().slice(0, 5))}`} />
              )}
              <SummaryItem icon={<Repeat className="h-4 w-4" />} label="Attempts" value="1 allowed" />
              <SummaryItem icon={<ShieldCheck className="h-4 w-4" />} label="Proctoring" value={lockOn ? "Enabled" : "Disabled"} />
            </dl>
          </section>

          {/* Examination rules */}
          <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h3 className="text-base font-semibold text-slate-900">Examination rules</h3>
            <p className="mt-1 text-[13px] text-slate-500">All candidates must read and comply with the following before starting.</p>

            <div className="mt-6 space-y-6">
              <RuleGroup
                label="Exam environment"
                items={[
                  <>Candidates must remain on this page until the <b>Submit Exam</b> action is used. The session will open in full screen and must stay in full screen throughout.</>,
                  <>Enable <b>Do Not Disturb</b> and close all other applications before beginning the exam.</>,
                ]}
              />
              <RuleGroup
                label="Monitored activity"
                items={[
                  <>Switching tabs or applications, minimizing the browser, locking the device, leaving full screen, or reloading the page will be recorded as <b>leaving the exam</b> and reported to the hiring team.</>,
                  <>Copy, paste, and right-click are disabled for the duration of the session.</>,
                ]}
              />
              <RuleGroup
                label="Saving and submission"
                items={[
                  <>Answers are saved automatically as the candidate types. The final submission is recorded when <b>Submit Exam</b> is used.</>,
                ]}
              />
            </div>
          </section>

          {/* Important notice */}
          <aside className="flex gap-3 rounded-lg border border-amber-200 border-l-4 border-l-amber-500 bg-amber-50 p-4 sm:p-5" role="note">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-900">Important</p>
              <p className="mt-1 text-[14px] leading-6 text-amber-900/90">
                {lockOn && allowed === 0
                  ? "Leaving the exam at any time will immediately end your session and submit your answers as they are. This action cannot be undone."
                  : lockOn
                    ? <>You will be allowed <b>{allowed} warning{allowed === 1 ? "" : "s"}</b>. Leaving the exam beyond that will immediately end your session and submit your answers as they are. This action cannot be undone.</>
                    : "Leaving the exam at any time will be recorded and reported to the hiring team. This action cannot be undone."}
              </p>
            </div>
          </aside>

          {/* Acknowledgement + Start */}
          <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <label htmlFor="exam-ack" className="flex cursor-pointer items-start gap-3">
              <input
                id="exam-ack"
                type="checkbox"
                checked={acknowledged}
                onChange={e => setAcknowledged(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-brand-700 focus:ring-2 focus:ring-brand-700 focus:ring-offset-0"
              />
              <span className="text-[14px] leading-6 text-slate-700">
                I have read and agree to the examination rules, and I understand that my activity during the exam is monitored.
              </span>
            </label>

            <button
              onClick={handleStart}
              disabled={!acknowledged}
              aria-disabled={!acknowledged}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-brand-700 py-3 text-sm font-semibold text-white transition hover:bg-brand-700/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              <PlayCircle className="h-4 w-4" aria-hidden="true" /> Start Exam
            </button>
            <p className="mt-2 text-center text-[12px] text-slate-500">The exam will open in full screen.</p>
          </section>

          {/* Footer */}
          <footer className="px-1 pt-2 pb-6 text-center text-[12px] leading-5 text-slate-500">
            {/* TODO: replace support email with a value from config once available */}
            <p>Having technical issues? Contact <a href="mailto:support@opshub.local" className="font-medium text-brand-700 hover:underline">support@opshub.local</a>.</p>
            <p className="mt-1">Activity during this session is recorded for assessment integrity only.</p>
          </footer>
        </div>
      )}

      {stage === "exam" && exam && (
        <div className="mx-auto max-w-2xl space-y-5 select-none">
          {/* Proctoring banner */}
          <div className={`sticky top-2 z-20 flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-xs font-medium shadow-sm ${lockOn && remaining === 0 ? "bg-rose-600 text-white" : "bg-brand-700 text-white"}`}>
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              {lockOn
                ? remaining === 0
                  ? "Final warning: leaving this page now will lock the exam."
                  : `Proctored exam · ${remaining} warning${remaining === 1 ? "" : "s"} left before the exam locks`
                : "Proctored exam · leaving this page is recorded"}
            </span>
            {canFullscreen && !isFullscreen && (
              <button onClick={enterFullscreen} className="flex shrink-0 items-center gap-1 rounded-md bg-white/15 px-2 py-1 hover:bg-white/25">
                <Maximize className="h-3.5 w-3.5" /> Full screen
              </button>
            )}
          </div>

          {/* Exam info card */}
          <div className={cardClass}>
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-700/10">
                <FileText className="h-5 w-5 text-brand-700" />
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-bold text-slate-800">{exam.title}</h2>
                <p className="mt-0.5 text-xs text-slate-400">Welcome, {app?.fullName}. Please answer all questions below.</p>
              </div>
            </div>
            {exam.instructions && (
              <div className="mt-4 rounded-xl bg-amber-50 p-4">
                <p className="mb-1 text-xs font-semibold text-amber-700">Instructions</p>
                <p className="text-sm text-amber-800 whitespace-pre-wrap">{exam.instructions}</p>
              </div>
            )}
            <div className="mt-3 flex items-center gap-4 text-xs text-slate-400">
              <span className="flex items-center gap-1"><FileText className="h-3.5 w-3.5" /> {exam.questions.length} question{exam.questions.length !== 1 ? "s" : ""}</span>
              {exam.candidateStartedAt && <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Started {new Date(exam.candidateStartedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}
            </div>
          </div>

          {/* Questions */}
          {exam.questions.map((q, i) => (
            <div key={i} className={cardClass}>
              <div className="mb-3 flex items-baseline gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white">{i + 1}</span>
                <p className="text-sm font-semibold text-slate-800">{q.question}</p>
              </div>
              <textarea
                className={inputClass + " min-h-[120px] resize-y select-text"}
                value={answers[i] ?? ""}
                onChange={e => setAnswers(prev => { const n = [...prev]; n[i] = e.target.value; return n; })}
                placeholder="Type your answer here..."
                rows={4}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          ))}

          {/* Submit */}
          {submitError && (
            <div className="mx-auto max-w-2xl rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertTriangle className="mb-0.5 mr-1.5 inline h-4 w-4" />{submitError}
            </div>
          )}
          <div className="mx-auto max-w-2xl pb-8">
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 py-3.5 text-sm font-semibold text-white transition hover:bg-brand-700/90 disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Submit Exam
            </button>
          </div>
        </div>
      )}

      {/* Clipboard notice */}
      {notice && (
        <div role="status" className="fixed inset-x-0 bottom-6 z-40 mx-auto w-fit max-w-[90vw] rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white shadow-lg">
          {notice}
        </div>
      )}

      {/* Exit warning */}
      {warningOpen && stage === "exam" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div role="alertdialog" aria-modal="true" aria-labelledby="exam-warning-title" className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100">
              <AlertTriangle className="h-7 w-7 text-amber-600" />
            </div>
            <h2 id="exam-warning-title" className="text-lg font-bold text-slate-900">You left the exam</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {lockOn
                ? remaining === 0
                  ? <>This was your last warning. <b>If you leave the exam page again, it will be locked</b> and your answers submitted as they are.</>
                  : <>This has been recorded. You have <b>{remaining} warning{remaining === 1 ? "" : "s"}</b> left before the exam locks.</>
                : <>This has been recorded and will be shared with the hiring team.</>}
            </p>
            <button
              autoFocus
              onClick={() => { setWarningOpen(false); enterFullscreen(); }}
              className="mt-5 w-full rounded-xl bg-brand-700 py-3 text-sm font-semibold text-white hover:bg-brand-700/90"
            >
              Return to the exam
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryItem({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        <span className="text-brand-700">{icon}</span>
        {label}
      </dt>
      <dd className="mt-1 text-[14px] font-medium text-slate-900">{value}</dd>
    </div>
  );
}

function RuleGroup({ label, items }: { label: string; items: ReactNode[] }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-700">{label}</p>
      <ol className="mt-2 space-y-2 text-[14px] leading-6 text-slate-700">
        {items.map((item, i) => (
          <li key={i} className="flex gap-3">
            <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">{i + 1}</span>
            <span className="min-w-0">{item}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
