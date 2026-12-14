"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ExamEndState, ExamRules, ExamVerify } from "@/components/public/exam/exam-intro";
import { ExamQuestions, type SaveState } from "@/components/public/exam/exam-questions";
import {
  getExamByToken, verifyExamCandidate, startExam, submitExamAnswers,
  recordExamViolation, saveExamDraft, submitExamOnTimeout, activeViolationCount, examAllowedExits, examLockEnabled,
  type Exam, type ExamViolationType, type JobApplication,
} from "@/lib/job-applications-store";
import { secondsLeft } from "@/lib/exam-view";

type Stage = "loading" | "invalid" | "verify" | "rules" | "exam" | "submitted" | "already" | "locked" | "timeup";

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
  const [save, setSave] = useState<SaveState>({ state: "idle" });
  const [now, setNow] = useState(() => Date.now());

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
      // The time limit ran out while the page was closed: send what was saved (Phase 8 A3).
      if (secondsLeft(result.exam) === 0) {
        const saved = result.exam.questions.map(q => q.answer ?? "");
        setExam(submitExamOnTimeout(token, saved) ?? result.exam);
        setStage("timeup");
        return;
      }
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

  // Time limit: tick once a second while a timed exam is on screen; at zero the answers so far are sent.
  const left = exam && stage === "exam" ? secondsLeft(exam, now) : null;
  useEffect(() => {
    if (stage !== "exam" || !exam || secondsLeft(exam) === null) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [stage, exam]);
  useEffect(() => {
    if (left !== 0) return;
    const updated = submitExamOnTimeout(token, answersRef.current);
    if (updated) setExam(updated);
    exitFullscreen();
    setWarningOpen(false);
    setStage("timeup");
  }, [left, token]);

  // Autosave answers so a lock or reload never loses work.
  useEffect(() => {
    if (stage !== "exam") return;
    const t = setTimeout(() => {
      saveExamDraft(token, answers);
      setSave({ state: "saved", at: new Date().toISOString() });
    }, 600);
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

  const lockOn = exam ? examLockEnabled(exam) : true;
  const allowed = exam ? examAllowedExits(exam) : 1;
  const used = exam ? activeViolationCount(exam) : 0;
  const remaining = Math.max(0, allowed - used);
  const center = "flex flex-1 items-start justify-center sm:items-center";

  if (stage === "loading") {
    return <div className={center}><p role="status" className="text-sm text-muted">Opening your exam…</p></div>;
  }

  if (stage === "invalid" || stage === "already" || stage === "submitted" || stage === "locked" || stage === "timeup") {
    return <div className={center} role={stage === "submitted" ? "status" : undefined}><ExamEndState stage={stage} allowed={allowed} exam={exam} /></div>;
  }

  return (
    <>
      {stage === "verify" && (
        <div className={center}>
          <ExamVerify exam={exam} value={verifyInput} error={verifyError}
            onChange={v => { setVerifyInput(v); setVerifyError(""); }} onSubmit={handleVerify} />
        </div>
      )}

      {stage === "rules" && exam && (
        <ExamRules exam={exam} candidate={app?.fullName} lockOn={lockOn} allowed={allowed} onStart={handleStart} />
      )}

      {stage === "exam" && exam && (
        <>
          <ExamQuestions
            exam={exam}
            candidate={app?.fullName}
            answers={answers}
            onAnswer={(i, v) => { setSave({ state: "saving" }); setAnswers(prev => { const n = [...prev]; n[i] = v; return n; }); }}
            save={save}
            lockOn={lockOn}
            remaining={remaining}
            secondsLeft={left}
            canFullscreen={canFullscreen}
            isFullscreen={isFullscreen}
            onFullscreen={enterFullscreen}
            onSubmit={handleSubmit}
            submitting={submitting}
          />
          {submitError && <p role="alert" className="mx-auto mt-3 max-w-[760px] text-sm text-danger-700 dark:text-rose-300">{submitError}</p>}
        </>
      )}

      {/* Clipboard notice */}
      {notice && (
        <div role="status" className="fixed inset-x-0 bottom-6 z-40 mx-auto w-fit max-w-[90vw] rounded-md bg-slate-900 px-4 py-2.5 text-sm text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
          {notice}
        </div>
      )}

      {/* Exit warning */}
      {warningOpen && stage === "exam" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div role="alertdialog" aria-modal="true" aria-labelledby="exam-warning-title" aria-describedby="exam-warning-body" className="w-full max-w-md rounded-lg border bg-surface-card p-6 shadow-lg">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-warning-50 text-warning-700 dark:bg-amber-950 dark:text-amber-300" aria-hidden="true">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <h2 id="exam-warning-title" className="mt-4 text-lg font-semibold text-primary">You left the exam</h2>
            <p id="exam-warning-body" className="mt-2 text-[15px] leading-6 text-secondary">
              {lockOn
                ? remaining === 0
                  ? <>That was your last warning. <b className="text-primary">If you leave the exam page again, it closes</b> and your answers are sent as they are.</>
                  : <>This was recorded. You have <b className="text-primary">{remaining} warning{remaining === 1 ? "" : "s"}</b> left before the exam closes.</>
                : <>This was recorded and will be shared with the hiring team.</>}
            </p>
            <Button autoFocus onClick={() => { setWarningOpen(false); enterFullscreen(); }} className="mt-5 h-11 w-full">
              Return to the exam
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
