"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  Upload, Camera, FileText, CheckCircle2, AlertTriangle, Loader2,
  User, Briefcase, GraduationCap, Award, Plus, Trash2, X,
} from "lucide-react";
import {
  getLinkByToken, isLinkValid, checkDuplicateApplication, submitApplication,
  type MaritalStatus, type MilitaryStatus, type ApplicationLink, type WorkExperience,
} from "@/lib/job-applications-store";

const QUALIFICATIONS = ["Diploma", "Bachelor", "Master", "PhD", "Other"];
const HOW_HEARD = ["LinkedIn", "Facebook", "Instagram", "Website", "Friend / Referral", "Other"];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const MAX_PHOTO_SIZE = 2 * 1024 * 1024; // 2 MB

function resizeImage(file: File, maxW: number, maxH: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = document.createElement("img");
      img.onload = () => {
        let w = img.width, h = img.height;
        if (w > maxW || h > maxH) {
          const ratio = Math.min(maxW / w, maxH / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

type FormData = {
  fullName: string;
  email: string;
  phone: string;
  birthDate: string;
  gender: "Male" | "Female";
  maritalStatus: MaritalStatus | "";
  militaryStatus: MilitaryStatus | "";
  address: string;
  jobTitle: string;
  yearsOfExperience: string;
  isFreelance: boolean;
  qualification: string;
  university: string;
  gpa: string;
  certificates: string;
  hobbies: string;
  howDidYouHear: string;
};

const INITIAL: FormData = {
  fullName: "", email: "", phone: "", birthDate: "",
  gender: "Male", maritalStatus: "", militaryStatus: "", address: "", jobTitle: "",
  yearsOfExperience: "", isFreelance: false, qualification: "",
  university: "", gpa: "", certificates: "", hobbies: "", howDidYouHear: "",
};

export default function ApplyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [link, setLink] = useState<ApplicationLink | null>(null);
  const [validity, setValidity] = useState<{ valid: boolean; reason?: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState<FormData>(INITIAL);
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState("");
  const [cv, setCv] = useState<string | null>(null);
  const [cvName, setCvName] = useState("");
  const [workExp, setWorkExp] = useState<WorkExperience[]>([{ companyName: "", jobTitle: "", from: "", to: "", responsibilities: "" }]);
  const [hobbiesList, setHobbiesList] = useState<string[]>([]);
  const [hobbyInput, setHobbyInput] = useState("");
  const [errors, setErrors] = useState<Partial<Record<keyof FormData | "photo" | "workExperience" | "cv" | "idFront" | "idBack", string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedApp, setSubmittedApp] = useState<{ id: string; fullName: string; jobTitle: string } | null>(null);
  const [submitError, setSubmitError] = useState("");

  const photoRef = useRef<HTMLInputElement>(null);
  const idFrontRef = useRef<HTMLInputElement>(null);
  const idBackRef = useRef<HTMLInputElement>(null);
  const [idFront, setIdFront] = useState<string | null>(null);
  const [idBack, setIdBack] = useState<string | null>(null);
  const cvRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const l = getLinkByToken(token);
    setLink(l ?? null);
    if (l) {
      setValidity(isLinkValid(l));
      setForm(f => ({ ...f, jobTitle: l.jobTitle }));
    } else {
      setValidity({ valid: false, reason: "Invalid application link." });
    }
    setLoading(false);
  }, [token]);

  const set = useCallback(<K extends keyof FormData>(key: K, val: FormData[K]) => {
    setForm(f => ({ ...f, [key]: val }));
    setErrors(e => ({ ...e, [key]: undefined }));
  }, []);

  async function handlePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_PHOTO_SIZE) {
      setErrors(prev => ({ ...prev, photo: "Photo must be under 2 MB" }));
      return;
    }
    try {
      const data = await resizeImage(file, 400, 400);
      setPhoto(data);
      setPhotoName(file.name);
      setErrors(prev => ({ ...prev, photo: undefined }));
    } catch { setErrors(prev => ({ ...prev, photo: "Failed to process photo" })); }
  }

  async function handleIdPhoto(e: React.ChangeEvent<HTMLInputElement>, side: "front" | "back") {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_PHOTO_SIZE) { setSubmitError(`ID ${side} photo must be under 2 MB`); return; }
    try {
      const data = await resizeImage(file, 800, 600);
      if (side === "front") setIdFront(data); else setIdBack(data);
    } catch { setSubmitError(`Failed to process ID ${side} photo`); }
  }

  async function handleCV(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE_SIZE) {
      setSubmitError("CV file must be under 5 MB");
      return;
    }
    try {
      const data = await fileToBase64(file);
      setCv(data);
      setCvName(file.name);
    } catch { setSubmitError("Failed to read CV file"); }
  }

  function validate(): boolean {
    const errs: typeof errors = {};

    if (!photo) errs.photo = "Photo required";
    if (!idFront) errs.idFront = "Required";
    if (!idBack) errs.idBack = "Required";
    if (!form.fullName.trim()) errs.fullName = "Required";
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = "Valid email required";
    if (!form.phone.trim() || form.phone.replace(/\D/g, "").length < 8) errs.phone = "Valid phone required";
    if (!form.birthDate) errs.birthDate = "Required";
    if (!form.maritalStatus) errs.maritalStatus = "Required";
    if (form.gender === "Male" && !form.militaryStatus) errs.militaryStatus = "Required";
    if (!form.address.trim()) errs.address = "Required";
    if (!form.jobTitle.trim()) errs.jobTitle = "Required";
    if (!form.yearsOfExperience && form.yearsOfExperience !== "0") errs.yearsOfExperience = "Required";
    if (!form.qualification) errs.qualification = "Required";
    if (!form.university.trim()) errs.university = "Required";
    if (!form.gpa.trim()) errs.gpa = "Required";
    if (!form.certificates.trim()) errs.certificates = "Required";
    if (hobbiesList.length === 0) errs.hobbies = "Add at least one hobby";
    if (!form.howDidYouHear) errs.howDidYouHear = "Required";
    if (form.yearsOfExperience !== "Fresh") {
      const w = workExp[0];
      if (!w?.companyName.trim() || !w?.jobTitle.trim() || !w?.from || !w?.to || !w?.responsibilities.trim()) errs.workExperience = "Please fill all fields in at least one work experience entry";
    }
    if (!cv) errs.cv = "CV / Resume is required";

    setErrors(errs);

    if (Object.keys(errs).length > 0) {
      setSubmitError("Please fill in all required fields highlighted in red.");
      setTimeout(() => document.querySelector("[data-error]")?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
      return false;
    }
    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError("");
    if (!validate()) return;

    setSubmitting(true);
    try {
      const dup = checkDuplicateApplication(form.email, form.phone, token);
      if (dup) { setSubmitError(dup); setSubmitting(false); return; }

      const yoe = form.yearsOfExperience.toLowerCase() === "fresh" || form.yearsOfExperience === "0"
        ? "Fresh" as const
        : parseInt(form.yearsOfExperience, 10);

      const app = submitApplication({
        linkToken: token,
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        birthDate: form.birthDate,
        gender: form.gender,
        maritalStatus: form.maritalStatus as MaritalStatus,
        militaryStatus: form.gender === "Male" && form.militaryStatus ? form.militaryStatus as MilitaryStatus : undefined,
        address: form.address.trim(),
        jobTitle: form.jobTitle.trim(),
        yearsOfExperience: typeof yoe === "number" && !isNaN(yoe) ? yoe : "Fresh",
        isFreelance: form.isFreelance,
        qualification: form.qualification,
        university: form.university.trim(),
        gpa: form.gpa.trim(),
        certificates: form.certificates.trim(),
        hobbies: hobbiesList.join(", "),
        workExperience: workExp.filter(w => w.companyName.trim()),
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
      setSubmittedApp({ id: app.id, fullName: app.fullName, jobTitle: app.jobTitle });
    } catch {
      setSubmitError("Something went wrong. Please try again.");
    }
    setSubmitting(false);
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-[#0B4F4B]" />
      </div>
    );
  }

  if (!validity?.valid) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-amber-100">
            <AlertTriangle className="h-8 w-8 text-amber-600" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">Link Unavailable</h1>
          <p className="mt-2 text-sm text-slate-500">{validity?.reason ?? "This link is not valid."}</p>
        </div>
      </div>
    );
  }

  if (submittedApp) {
    const ref = submittedApp.id.slice(-8).toUpperCase();
    const firstName = submittedApp.fullName.split(" ")[0];
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 px-4 py-10">
        {/* Header */}
        <div className="mx-auto mb-6 flex max-w-[520px] items-center gap-3 border-b border-slate-200 pb-4">
          <Image src="/Logo.png" alt="B Investment" width={44} height={44} className="rounded-lg" onError={() => {}} />
          <div>
            <h1 className="text-base font-semibold text-slate-900">B Investment</h1>
            <p className="text-xs text-slate-500">Job Application</p>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[520px] space-y-4">
          {/* Hero card */}
          <div className="rounded-2xl border border-emerald-200 bg-white px-6 py-8 text-center shadow-sm">
            <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-emerald-100">
              <CheckCircle2 className="h-8 w-8 text-emerald-600" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Application received, {firstName}!</h2>
            <p className="mt-2 text-sm text-slate-500 leading-relaxed">
              Your application for <span className="font-semibold text-slate-700">{submittedApp.jobTitle}</span> has been submitted successfully.
              Our HR team will review it and reach out to you on the contact details you provided.
            </p>
            {/* Reference number */}
            <div className="mx-auto mt-5 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Reference</span>
              <span className="font-mono text-sm font-bold text-slate-800">{ref}</span>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">Save this number to track your application status.</p>
            <a
              href={`/apply/status?ref=${ref}`}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#0B4F4B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#063C39] transition"
            >
              Track your application →
            </a>
          </div>

          {/* What happens next */}
          <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm">
            <h3 className="mb-4 text-sm font-bold text-slate-800">What happens next</h3>
            <ol className="space-y-4">
              {[
                {
                  step: "1",
                  title: "Application review",
                  desc: "Our HR team will read through your application and assess your profile against the role requirements. This usually takes 2–5 business days.",
                  color: "bg-blue-100 text-blue-700",
                },
                {
                  step: "2",
                  title: "Interview invitation",
                  desc: "If your profile is a match, you'll receive a call or WhatsApp message from our team to schedule an interview. Make sure your phone is reachable.",
                  color: "bg-purple-100 text-purple-700",
                },
                {
                  step: "3",
                  title: "Assessment (if applicable)",
                  desc: "Some positions include a short written assessment. If this applies to you, you'll receive a secure exam link by WhatsApp.",
                  color: "bg-amber-100 text-amber-700",
                },
                {
                  step: "4",
                  title: "Decision",
                  desc: "You'll be contacted either way — whether you're moving forward or not. We appreciate your time and effort.",
                  color: "bg-teal-100 text-teal-700",
                },
              ].map(({ step, title, desc, color }) => (
                <li key={step} className="flex gap-3">
                  <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${color}`}>{step}</span>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Footer note */}
          <p className="text-center text-xs text-slate-400 pb-4">
            Questions? Contact our HR team directly and quote reference <span className="font-mono font-semibold text-slate-600">{ref}</span>.
          </p>
        </div>
      </div>
    );
  }

  const baseFieldClass = "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#0B4F4B] focus:ring-2 focus:ring-[#0B4F4B]/20";
  const fieldClass = (key: keyof FormData | "photo") =>
    `w-full rounded-xl border ${errors[key] ? "border-red-400 ring-1 ring-red-200" : "border-slate-200"} bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#0B4F4B] focus:ring-2 focus:ring-[#0B4F4B]/20`;
  const labelClass = "block text-xs font-semibold text-slate-600 mb-1.5";
  const errClass = "text-[11px] text-red-500 mt-0.5";

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 py-8 px-4">
      <div className="mx-auto max-w-2xl">
        {/* Header */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 h-14 w-14 overflow-hidden rounded-xl bg-white shadow-sm">
            <Image src="/Logo.png" alt="OpsHub" width={56} height={56} className="h-full w-full object-contain" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Job Application</h1>
          <p className="mt-1 text-sm text-slate-500">
            Applying for: <span className="font-semibold text-[#0B4F4B]">{link?.jobTitle}</span>
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Photo Upload */}
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
              <Camera className="h-4 w-4 text-[#0B4F4B]" /> Photo
            </h2>
            <div className="flex items-center gap-4">
              <div
                className={`grid h-24 w-24 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border-2 border-dashed ${errors.photo ? "border-red-400 bg-red-50" : "border-slate-200 bg-slate-50"} transition hover:border-[#0B4F4B]`}
                onClick={() => photoRef.current?.click()}
              >
                {photo ? (
                  <img src={photo} alt="Photo" className="h-full w-full object-cover" />
                ) : (
                  <User className="h-8 w-8 text-slate-300" />
                )}
              </div>
              <div>
                <button type="button" onClick={() => photoRef.current?.click()} className="rounded-lg bg-[#0B4F4B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#063C39]">
                  Upload Photo
                </button>
                <p className="mt-1 text-[11px] text-slate-400">JPG or PNG, max 2 MB</p>
                {photoName && <p className="mt-0.5 text-[11px] text-slate-500">{photoName}</p>}
                {errors.photo && <p className={errClass}>{errors.photo}</p>}
              </div>
              <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handlePhoto} />
            </div>
          </div>

          {/* National ID Photos */}
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
              <FileText className="h-4 w-4 text-[#0B4F4B]" /> National ID *
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold text-slate-600">Front Side</p>
                <div
                  data-error={errors.idFront ? "1" : undefined}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed ${idFront ? "border-emerald-300 bg-emerald-50" : errors.idFront ? "border-red-400 bg-red-50" : "border-slate-200 bg-slate-50"} p-4 transition hover:border-[#0B4F4B]`}
                  onClick={() => idFrontRef.current?.click()}
                >
                  {idFront ? (
                    <img src={idFront} alt="ID Front" className="h-16 w-24 rounded-lg object-cover" />
                  ) : (
                    <Upload className="h-6 w-6 text-slate-400" />
                  )}
                  <p className="text-xs text-slate-500">{idFront ? "Change front photo" : "Upload front photo"}</p>
                </div>
                {errors.idFront && <p className={errClass}>Required</p>}
                <input ref={idFrontRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => handleIdPhoto(e, "front")} />
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold text-slate-600">Back Side</p>
                <div
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed ${idBack ? "border-emerald-300 bg-emerald-50" : errors.idBack ? "border-red-400 bg-red-50" : "border-slate-200 bg-slate-50"} p-4 transition hover:border-[#0B4F4B]`}
                  onClick={() => idBackRef.current?.click()}
                >
                  {idBack ? (
                    <img src={idBack} alt="ID Back" className="h-16 w-24 rounded-lg object-cover" />
                  ) : (
                    <Upload className="h-6 w-6 text-slate-400" />
                  )}
                  <p className="text-xs text-slate-500">{idBack ? "Change back photo" : "Upload back photo"}</p>
                </div>
                {errors.idBack && <p className={errClass}>Required</p>}
                <input ref={idBackRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => handleIdPhoto(e, "back")} />
              </div>
            </div>
          </div>

          {/* Personal Information */}
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
              <User className="h-4 w-4 text-[#0B4F4B]" /> Personal Information
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Full Name *</label>
                <input className={fieldClass("fullName")} value={form.fullName} onChange={e => set("fullName", e.target.value)} placeholder="Enter your full name" />
                {errors.fullName && <p className={errClass}>{errors.fullName}</p>}
              </div>
              <div>
                <label className={labelClass}>Email *</label>
                <input type="email" className={fieldClass("email")} value={form.email} onChange={e => set("email", e.target.value)} placeholder="email@example.com" />
                {errors.email && <p className={errClass}>{errors.email}</p>}
              </div>
              <div>
                <label className={labelClass}>Phone *</label>
                <input type="tel" className={fieldClass("phone")} value={form.phone} onChange={e => set("phone", e.target.value)} placeholder="+20 1XX XXX XXXX" />
                {errors.phone && <p className={errClass}>{errors.phone}</p>}
              </div>
              <div>
                <label className={labelClass}>Date of Birth *</label>
                <input type="date" className={fieldClass("birthDate")} value={form.birthDate} onChange={e => set("birthDate", e.target.value)} />
                {errors.birthDate && <p className={errClass}>{errors.birthDate}</p>}
              </div>
              <div>
                <label className={labelClass}>Gender *</label>
                <select className={fieldClass("gender")} value={form.gender} onChange={e => set("gender", e.target.value as "Male" | "Female")}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Marital Status *</label>
                <select className={fieldClass("maritalStatus")} value={form.maritalStatus} onChange={e => set("maritalStatus", e.target.value as MaritalStatus)}>
                  <option value="">Select...</option>
                  <option value="Single">Single</option>
                  <option value="Married">Married</option>
                  <option value="Divorced">Divorced</option>
                </select>
                {errors.maritalStatus && <p className={errClass}>{errors.maritalStatus}</p>}
              </div>
              {form.gender === "Male" && (
                <div>
                  <label className={labelClass}>Military Service Status *</label>
                  <select className={fieldClass("militaryStatus")} value={form.militaryStatus} onChange={e => set("militaryStatus", e.target.value as MilitaryStatus)}>
                    <option value="">Select...</option>
                    <option value="Completed">Completed</option>
                    <option value="Exempted">Exempted</option>
                    <option value="Postponed">Postponed</option>
                    <option value="Currently Serving">Currently Serving</option>
                    <option value="Not Applicable">Not Applicable</option>
                  </select>
                  {errors.militaryStatus && <p className={errClass}>{errors.militaryStatus}</p>}
                </div>
              )}
              <div className={form.gender === "Male" ? "" : "sm:col-span-2"}>
                <label className={labelClass}>Address *</label>
                <input className={fieldClass("address")} value={form.address} onChange={e => set("address", e.target.value)} placeholder="Full address" />
                {errors.address && <p className={errClass}>{errors.address}</p>}
              </div>
            </div>
          </div>

          {/* Professional Information */}
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
              <Briefcase className="h-4 w-4 text-[#0B4F4B]" /> Professional Information
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Job Title *</label>
                <input className={fieldClass("jobTitle")} value={form.jobTitle} onChange={e => set("jobTitle", e.target.value)} placeholder="Position applying for" />
                {errors.jobTitle && <p className={errClass}>{errors.jobTitle}</p>}
              </div>
              <div>
                <label className={labelClass}>Years of Experience *</label>
                <select className={fieldClass("yearsOfExperience")} value={form.yearsOfExperience} onChange={e => set("yearsOfExperience", e.target.value)}>
                  <option value="">Select...</option>
                  <option value="0">Fresh Graduate</option>
                  <option value="1">1 Year</option>
                  <option value="2">2 Years</option>
                  <option value="3">3 Years</option>
                  <option value="4">4 Years</option>
                  <option value="5">5 Years</option>
                  <option value="6">6-8 Years</option>
                  <option value="9">9-10 Years</option>
                  <option value="11">10+ Years</option>
                </select>
                {errors.yearsOfExperience && <p className={errClass}>{errors.yearsOfExperience}</p>}
              </div>
            </div>
          </div>

          {/* Work Experience */}
          <div className={`rounded-2xl bg-white p-5 shadow-sm ${errors.workExperience ? "ring-2 ring-red-400" : ""}`} data-error={errors.workExperience ? "1" : undefined}>
            <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
              <Briefcase className="h-4 w-4 text-[#0B4F4B]" /> Work Experience
            </h2>
            <p className="mb-3 text-xs text-slate-400">At least 1 required (optional for fresh graduates). Add up to 3 most recent positions.</p>
            {errors.workExperience && <p className="mb-3 text-xs font-medium text-red-500">{errors.workExperience}</p>}

            {workExp.map((w, i) => (
              <div key={i} className={`mb-4 rounded-xl border bg-slate-50 p-4 relative ${errors.workExperience && i === 0 ? "border-red-400" : "border-slate-200"}`}>
                {i > 0 && (
                  <button type="button" onClick={() => setWorkExp(prev => prev.filter((_, j) => j !== i))} className="absolute top-3 right-3 rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-500" title="Remove">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Company Name *</label>
                    <input className={baseFieldClass} value={w.companyName} onChange={e => { const v = [...workExp]; v[i] = { ...v[i], companyName: e.target.value }; setWorkExp(v); }} placeholder="Company name" />
                  </div>
                  <div>
                    <label className={labelClass}>Job Title *</label>
                    <input className={baseFieldClass} value={w.jobTitle} onChange={e => { const v = [...workExp]; v[i] = { ...v[i], jobTitle: e.target.value }; setWorkExp(v); }} placeholder="Your role" />
                  </div>
                  <div>
                    <label className={labelClass}>From *</label>
                    <input type="month" className={baseFieldClass} value={w.from} onChange={e => { const v = [...workExp]; v[i] = { ...v[i], from: e.target.value }; setWorkExp(v); }} />
                  </div>
                  <div>
                    <label className={labelClass}>To *</label>
                    <input type="month" className={baseFieldClass} value={w.to} onChange={e => { const v = [...workExp]; v[i] = { ...v[i], to: e.target.value }; setWorkExp(v); }} placeholder="Present" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Key Responsibilities *</label>
                    <textarea className={baseFieldClass + " min-h-[60px] resize-y"} value={w.responsibilities} onChange={e => { const v = [...workExp]; v[i] = { ...v[i], responsibilities: e.target.value }; setWorkExp(v); }} placeholder="Brief description of your role and responsibilities" rows={2} />
                  </div>
                </div>
              </div>
            ))}

            {workExp.length < 3 && (
              <button type="button" onClick={() => setWorkExp(prev => [...prev, { companyName: "", jobTitle: "", from: "", to: "", responsibilities: "" }])}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 py-3 text-xs font-semibold text-slate-500 hover:border-[#0B4F4B] hover:text-[#0B4F4B] transition">
                <Plus className="h-4 w-4" /> Add Work Experience {workExp.length > 0 && `(${workExp.length}/3)`}
              </button>
            )}
          </div>

          {/* Education */}
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
              <GraduationCap className="h-4 w-4 text-[#0B4F4B]" /> Education
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Qualification *</label>
                <select className={fieldClass("qualification")} value={form.qualification} onChange={e => set("qualification", e.target.value)}>
                  <option value="">Select...</option>
                  {QUALIFICATIONS.map(q => <option key={q} value={q}>{q}</option>)}
                </select>
                {errors.qualification && <p className={errClass}>{errors.qualification}</p>}
              </div>
              <div>
                <label className={labelClass}>University *</label>
                <input className={fieldClass("university")} value={form.university} onChange={e => set("university", e.target.value)} placeholder="University name" />
                {errors.university && <p className={errClass}>{errors.university}</p>}
              </div>
              <div>
                <label className={labelClass}>GPA *</label>
                <input className={fieldClass("gpa")} value={form.gpa} onChange={e => set("gpa", e.target.value)} placeholder="e.g. 3.5 / 4.0" />
                {errors.gpa && <p className={errClass}>{errors.gpa}</p>}
              </div>
            </div>
          </div>

          {/* Additional */}
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
              <Award className="h-4 w-4 text-[#0B4F4B]" /> Additional Information
            </h2>
            <div className="grid gap-4">
              <div>
                <label className={labelClass}>Certificates / Courses *</label>
                <textarea className={fieldClass("certificates") + " min-h-[80px] resize-y"} value={form.certificates} onChange={e => set("certificates", e.target.value)} placeholder="List any relevant certificates or courses..." rows={3} />
                {errors.certificates && <p className={errClass}>{errors.certificates}</p>}
              </div>
              <div>
                <label className={labelClass}>Hobbies *</label>
                <div className={`rounded-xl border bg-white p-2 ${errors.hobbies ? "border-red-400" : "border-slate-200"}`}>
                  {hobbiesList.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {hobbiesList.map((h, i) => (
                        <span key={i} className="inline-flex items-center gap-1 rounded-full bg-[#0B4F4B]/10 px-3 py-1 text-xs font-medium text-[#0B4F4B]">
                          {h}
                          <button type="button" onClick={() => setHobbiesList(prev => prev.filter((_, j) => j !== i))} className="ml-0.5 rounded-full p-0.5 hover:bg-[#0B4F4B]/20 transition">
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] transition" value={hobbyInput} onChange={e => setHobbyInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); const v = hobbyInput.trim(); if (v && !hobbiesList.includes(v)) { setHobbiesList(prev => [...prev, v]); setHobbyInput(""); } } }} placeholder="Type a hobby and press Add" />
                    <button type="button" onClick={() => { const v = hobbyInput.trim(); if (v && !hobbiesList.includes(v)) { setHobbiesList(prev => [...prev, v]); setHobbyInput(""); } }} className="flex items-center gap-1 rounded-lg bg-[#0B4F4B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0B4F4B]/90 transition">
                      <Plus className="h-3.5 w-3.5" /> Add
                    </button>
                  </div>
                </div>
                {errors.hobbies && <p className={errClass}>{errors.hobbies}</p>}
              </div>
              <div>
                <label className={labelClass}>How did you hear about us? *</label>
                <select className={fieldClass("howDidYouHear")} value={form.howDidYouHear} onChange={e => set("howDidYouHear", e.target.value)}>
                  <option value="">Select...</option>
                  {HOW_HEARD.map(h => <option key={h} value={h}>{h}</option>)}
                </select>
                {errors.howDidYouHear && <p className={errClass}>{errors.howDidYouHear}</p>}
              </div>
            </div>
          </div>

          {/* CV Upload */}
          <div className={`rounded-2xl bg-white p-5 shadow-sm ${errors.cv ? "ring-2 ring-red-400" : ""}`} data-error={errors.cv ? "1" : undefined}>
            <h2 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
              <FileText className="h-4 w-4 text-[#0B4F4B]" /> Resume / CV *
            </h2>
            <div
              className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed bg-slate-50 p-4 transition hover:border-[#0B4F4B] ${errors.cv ? "border-red-400" : "border-slate-200"}`}
              onClick={() => cvRef.current?.click()}
            >
              <Upload className="h-6 w-6 text-slate-400" />
              <div>
                {cvName ? (
                  <p className="text-sm font-medium text-slate-700">{cvName}</p>
                ) : (
                  <p className="text-sm text-slate-500">Click to upload your CV (PDF, DOC, DOCX — max 5 MB)</p>
                )}
              </div>
            </div>
            {errors.cv && <p className="mt-1.5 text-xs font-medium text-red-500">{errors.cv}</p>}
            <input ref={cvRef} type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={handleCV} />
          </div>

          {/* Submit */}
          {submitError && (
            <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertTriangle className="mb-0.5 mr-1.5 inline h-4 w-4" />{submitError}
            </div>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#0B4F4B] py-3.5 text-sm font-bold text-white shadow-lg shadow-[#0B4F4B]/20 transition hover:bg-[#063C39] disabled:opacity-50"
          >
            {submitting ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : "Submit Application"}
          </button>
          <p className="text-center text-[11px] text-slate-400">
            Your information is confidential and will only be used for recruitment purposes.
          </p>
        </form>
      </div>
    </div>
  );
}
