"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import {
  getLinkByToken, isLinkValid, checkDuplicateApplication, submitApplication,
  type MaritalStatus, type MilitaryStatus, type ApplicationLink, type WorkExperience,
} from "@/lib/job-applications-store";
import {
  APPLY_STEPS, EMPTY_APPLY_FORM, EMPTY_WORK, MAX_FILE_SIZE, MAX_PHOTO_SIZE, applicationReference, experienceValue,
  firstInvalidStep, orderedErrors, validateApplyStep, workEntryStarted,
  type ApplyDraft, type ApplyErrors, type ApplyFieldKey, type ApplyForm,
} from "@/lib/apply-form";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { clearApplyDraft, draftExpiresAt, draftIsEmpty, loadApplyDraft, saveApplyDraft } from "@/lib/apply-draft";
import { fmtDateGB } from "@/lib/format";
import { FormAlert, Spinner, StatePanel, Steps } from "@/components/public/public-ui";
import { EducationFields, ExperienceFields, PersonalFields } from "@/components/public/apply/apply-steps";
import { ApplyReview, ApplySuccess } from "@/components/public/apply/apply-review";
import { CV_ACCEPT, FileUpload, IMAGE_ACCEPT, ImageUpload, fileToBase64, resizeImage } from "@/components/public/apply/uploads";
import { HRContactLinks } from "@/components/public/support-contact";

const STEP_TITLES = APPLY_STEPS.map(s => s.title);
const STEP_INTRO: Record<string, string> = {
  personal: "Tell us who you are. Your photo helps HR recognise you at the interview.",
  experience: "The role you're applying for and where you've worked.",
  education: "Your studies, courses and a little about you.",
  documents: "Your national ID and CV. HR sees them only after you send the application.",
  review: "Check everything once more. You can't change your application after sending it.",
};
/** The element that receives focus for each field with an error. */
const FOCUS_ID: Partial<Record<ApplyFieldKey, string>> = {
  photo: "ap-photo-btn", fullName: "ap-name", email: "ap-email", phone: "ap-phone", birthDate: "ap-dob-day", gender: "ap-gender",
  maritalStatus: "ap-marital", militaryStatus: "ap-military", address: "ap-address", jobTitle: "ap-title", yearsOfExperience: "ap-years",
  work: "ap-work-0-company", qualification: "ap-qual", university: "ap-uni", gpa: "ap-gpa", certificates: "ap-certs",
  hobbies: "ap-hobby", howDidYouHear: "ap-heard", idFront: "ap-id-front-btn", idBack: "ap-id-back-btn", cv: "ap-cv-btn",
};

export default function ApplyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [link, setLink] = useState<ApplicationLink | null>(null);
  const [validity, setValidity] = useState<{ valid: boolean; reason?: string } | null>(null);

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<ApplyForm>(EMPTY_APPLY_FORM);
  const [work, setWork] = useState<WorkExperience[]>([{ ...EMPTY_WORK }]);
  const [hobbies, setHobbies] = useState<string[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [idFront, setIdFront] = useState<string | null>(null);
  const [idBack, setIdBack] = useState<string | null>(null);
  const [cv, setCv] = useState<string | null>(null);
  const [cvName, setCvName] = useState("");
  const [cvSize, setCvSize] = useState<number | null>(null);
  const [errors, setErrors] = useState<ApplyErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState<{ id: string; fullName: string; jobTitle: string } | null>(null);
  // Phase 8 A4: typed fields are kept on this device for 7 days; uploads never are.
  const [draftReady, setDraftReady] = useState(false);
  const [restoredAt, setRestoredAt] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [startOverOpen, setStartOverOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    const l = getLinkByToken(token);
    setLink(l ?? null);
    if (l) {
      const v = isLinkValid(l);
      setValidity(v);
      setForm(f => ({ ...f, jobTitle: l.jobTitle }));
      const d = v.valid ? loadApplyDraft(token) : null;
      if (d && !draftIsEmpty(d, l.jobTitle)) {
        setForm(d.form);
        setWork(d.work.length ? d.work : [{ ...EMPTY_WORK }]);
        setHobbies(d.hobbies);
        setStep(Math.min(d.step, APPLY_STEPS.length - 1));
        setRestoredAt(d.savedAt);
        setSavedAt(d.savedAt);
      }
      setDraftReady(true);
    } else {
      setValidity({ valid: false, reason: "Invalid application link." });
    }
  }, [token]);

  // Moving between steps: back to the top, focus on the step heading.
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    window.scrollTo({ top: 0 });
    headingRef.current?.focus();
  }, [step]);

  // Keep what was typed (never the uploads), half a second after the last change.
  useEffect(() => {
    if (!draftReady || submitted || !link) return;
    const t = setTimeout(() => {
      if (draftIsEmpty({ form, work, hobbies }, link.jobTitle)) return;
      if (saveApplyDraft(token, { step, form, work, hobbies })) setSavedAt(new Date().toISOString());
    }, 500);
    return () => clearTimeout(t);
  }, [draftReady, submitted, link, token, step, form, work, hobbies]);

  function startOver() {
    clearApplyDraft(token);
    setForm({ ...EMPTY_APPLY_FORM, jobTitle: link?.jobTitle ?? "" });
    setWork([{ ...EMPTY_WORK }]);
    setHobbies([]);
    setPhoto(null); setIdFront(null); setIdBack(null); setCv(null); setCvName(""); setCvSize(null);
    setErrors({}); setSubmitError("");
    setRestoredAt(null); setSavedAt(null);
    setStep(0);
    setTimeout(() => headingRef.current?.focus(), 0);
  }

  const set = useCallback(<K extends keyof ApplyForm>(key: K, val: ApplyForm[K]) => {
    setForm(f => ({ ...f, [key]: val }));
    setErrors(e => ({ ...e, [key]: undefined }));
  }, []);
  const clear = (key: ApplyFieldKey) => setErrors(e => ({ ...e, [key]: undefined }));

  const draft: ApplyDraft = { form, hobbies, work, photo: !!photo, idFront: !!idFront, idBack: !!idBack, cv: !!cv };
  const stepKey = APPLY_STEPS[step].key;

  function showErrors(key: typeof stepKey, errs: ApplyErrors) {
    setErrors(errs);
    const first = orderedErrors(key, errs)[0];
    if (first) setTimeout(() => document.getElementById(FOCUS_ID[first[0]] ?? "")?.focus(), 0);
  }

  function next() {
    const errs = validateApplyStep(stepKey, draft);
    if (Object.keys(errs).length) { showErrors(stepKey, errs); return; }
    setErrors({});
    setStep(s => Math.min(s + 1, APPLY_STEPS.length - 1));
  }

  function goTo(key: typeof stepKey) {
    setErrors({});
    setStep(APPLY_STEPS.findIndex(s => s.key === key));
  }

  function handleSubmit() {
    setSubmitError("");
    const bad = firstInvalidStep(draft);
    if (bad) { goTo(bad); setTimeout(() => showErrors(bad, validateApplyStep(bad, draft)), 0); return; }
    setSubmitting(true);
    try {
      const dup = checkDuplicateApplication(form.email, form.phone, token);
      if (dup) { setSubmitError(dup); setSubmitting(false); return; }
      const app = submitApplication({
        linkToken: token,
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        birthDate: form.birthDate,
        gender: form.gender as "Male" | "Female",
        maritalStatus: form.maritalStatus as MaritalStatus,
        militaryStatus: form.gender === "Male" && form.militaryStatus ? form.militaryStatus as MilitaryStatus : undefined,
        address: form.address.trim(),
        jobTitle: form.jobTitle.trim(),
        yearsOfExperience: experienceValue(form),
        isFreelance: form.isFreelance,
        qualification: form.qualification,
        university: form.university.trim(),
        gpa: form.gpa.trim(),
        certificates: form.certificates.trim(),
        hobbies: hobbies.join(", "),
        workExperience: work.filter(workEntryStarted),
        howDidYouHear: form.howDidYouHear,
        photoData: photo ?? undefined,
        idFrontData: idFront ?? undefined,
        idBackData: idBack ?? undefined,
        cvFileName: cvName || undefined,
        cvData: cv ?? undefined,
        rejectedReason: undefined,
        approvedBy: undefined,
        approvedAt: undefined,
      });
      clearApplyDraft(token);
      setSubmitted({ id: app.id, fullName: app.fullName, jobTitle: app.jobTitle });
      window.scrollTo({ top: 0 });
    } catch {
      setSubmitError("Something went wrong sending your application. Please try again.");
    }
    setSubmitting(false);
  }

  const center = "flex flex-1 items-start justify-center sm:items-center";
  if (!validity) return <div className={center}><p role="status" className="text-sm text-muted">Opening the application form…</p></div>;

  if (!validity.valid) {
    return (
      <div className={center}>
        <StatePanel tone="warning" title="This application link isn't open">
          <p className="text-pretty">{validity.reason ?? "This link is not valid."} Links are made for one job opening and close when it is filled or the date passes.</p>
          <p className="text-[14px] text-muted">Still interested? Ask HR for a new link<HRContactLinks prefix=": " />.</p>
        </StatePanel>
      </div>
    );
  }

  if (submitted) {
    return <div className={center}><ApplySuccess reference={applicationReference(submitted.id)} firstName={submitted.fullName.split(" ")[0]} jobTitle={submitted.jobTitle} /></div>;
  }

  const errorList = orderedErrors(stepKey, errors);
  const last = step === APPLY_STEPS.length - 1;
  return (
    <div className="mx-auto w-full max-w-[640px]">
      <p className="text-sm text-secondary">Job application · <span className="font-medium text-primary">{link?.jobTitle}</span></p>
      <Steps steps={STEP_TITLES} current={step} className="mt-3" />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13px] text-muted">
        <p>
          Your progress is saved on this device{savedAt ? ` until ${fmtDateGB(draftExpiresAt(savedAt).toISOString())}` : " for 7 days"}. Photos and files are not saved.
        </p>
        <button type="button" onClick={() => setStartOverOpen(true)}
          className="inline-flex items-center gap-1 rounded font-medium text-link underline-offset-4 hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Start over
        </button>
      </div>
      {restoredAt && (!photo || !idFront || !idBack || !cv) && (
        <div className="mt-3">
          <FormAlert tone="info" onDismiss={() => setRestoredAt(null)}>
            <p><b>We brought back what you typed on {fmtDateGB(restoredAt)}.</b> Files are not kept on the device, so please add them again:{" "}
              {[!photo && "your photo (About you)", (!idFront || !idBack) && "both sides of your national ID (Documents)", !cv && "your CV (Documents)"].filter(Boolean).join(", ")}.</p>
          </FormAlert>
        </div>
      )}

      <section className="mt-4 rounded-lg border bg-surface-card p-5 shadow-sm sm:p-8">
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-semibold tracking-tight text-primary outline-none sm:text-2xl">{APPLY_STEPS[step].title}</h1>
        <p className="mt-1.5 text-[15px] leading-6 text-secondary">{STEP_INTRO[stepKey]}</p>

        {errorList.length > 1 && (
          <div className="mt-4">
            <FormAlert>
              <p className="font-medium">{errorList.length} things need your attention before you continue:</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {errorList.map(([key, msg]) => (
                  <li key={key}>
                    <a href={`#${FOCUS_ID[key] ?? ""}`} className="underline underline-offset-4 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                      onClick={e => { e.preventDefault(); const el = document.getElementById(FOCUS_ID[key] ?? ""); el?.scrollIntoView({ block: "center" }); el?.focus(); }}>
                      {msg}
                    </a>
                  </li>
                ))}
              </ul>
            </FormAlert>
          </div>
        )}

        <form className="mt-6 space-y-6" noValidate onSubmit={e => { e.preventDefault(); if (last) handleSubmit(); else next(); }}>
          {stepKey === "personal" && (
            <>
              <ImageUpload id="ap-photo" label="Your photo" shape="portrait" hint="A clear, recent photo of your face. JPG, PNG or WebP, up to 2 MB."
                accept={IMAGE_ACCEPT} maxBytes={MAX_PHOTO_SIZE} what="The photo" preview={photo} error={errors.photo}
                onError={m => setErrors(e => ({ ...e, photo: m }))}
                onFile={async f => { setPhoto(await resizeImage(f, 400, 400)); clear("photo"); }} />
              <PersonalFields form={form} set={set} errors={errors} />
            </>
          )}
          {stepKey === "experience" && <ExperienceFields form={form} set={set} errors={errors} work={work} setWork={w => { setWork(w); clear("work"); }} />}
          {stepKey === "education" && <EducationFields form={form} set={set} errors={errors} hobbies={hobbies} setHobbies={h => { setHobbies(h); clear("hobbies"); }} />}
          {stepKey === "documents" && (
            <div className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <ImageUpload id="ap-id-front" label="National ID, front" hint="The side with your photo. Up to 2 MB."
                  accept={IMAGE_ACCEPT} maxBytes={MAX_PHOTO_SIZE} what="The front photo" preview={idFront} error={errors.idFront}
                  onError={m => setErrors(e => ({ ...e, idFront: m }))}
                  onFile={async f => { setIdFront(await resizeImage(f, 800, 600)); clear("idFront"); }} />
                <ImageUpload id="ap-id-back" label="National ID, back" hint="Up to 2 MB."
                  accept={IMAGE_ACCEPT} maxBytes={MAX_PHOTO_SIZE} what="The back photo" preview={idBack} error={errors.idBack}
                  onError={m => setErrors(e => ({ ...e, idBack: m }))}
                  onFile={async f => { setIdBack(await resizeImage(f, 800, 600)); clear("idBack"); }} />
              </div>
              <FileUpload id="ap-cv" label="CV" hint="PDF or Word, up to 5 MB." accept={CV_ACCEPT} maxBytes={MAX_FILE_SIZE} what="The CV"
                fileName={cvName} fileSize={cvSize} error={errors.cv}
                onError={m => setErrors(e => ({ ...e, cv: m }))}
                onFile={async f => { setCv(await fileToBase64(f)); setCvName(f.name); setCvSize(f.size); clear("cv"); }} />
            </div>
          )}
          {stepKey === "review" && (
            <ApplyReview form={form} work={work} hobbies={hobbies} photo={photo} idFront={idFront} idBack={idBack} cvName={cvName} onEdit={goTo} />
          )}

          {submitError && <FormAlert>{submitError}</FormAlert>}

          <div className="flex flex-col-reverse gap-2 border-t border-muted pt-5 sm:flex-row sm:justify-between">
            {step > 0
              ? <Button type="button" variant="outline" className="h-11" onClick={() => { setErrors({}); setStep(s => s - 1); }}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back</Button>
              : <span />}
            <Button type="submit" className="h-11 sm:min-w-40" disabled={submitting} aria-busy={submitting}>
              {submitting && <Spinner />}
              {last ? (submitting ? "Sending…" : "Send application") : <>Next: {APPLY_STEPS[step + 1].title} <ArrowRight className="h-4 w-4" aria-hidden="true" /></>}
            </Button>
          </div>
        </form>
      </section>

      <ConfirmDialog
        open={startOverOpen}
        onOpenChange={setStartOverOpen}
        title="Start over?"
        description="Everything you typed and added in this application is removed from this device, and the form starts again at step 1."
        confirmLabel="Start over"
        variant="danger"
        onConfirm={() => { setStartOverOpen(false); startOver(); }}
      />
    </div>
  );
}
