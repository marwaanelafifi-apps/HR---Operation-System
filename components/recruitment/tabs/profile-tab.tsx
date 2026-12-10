"use client";

import { useCallback, useState } from "react";
import { Briefcase, Download, Eye, EyeOff, FileText, GraduationCap, Lock, User } from "lucide-react";
import { friendlyDate } from "@/lib/format";
import type { JobApplication } from "@/lib/job-applications-store";
import { fmtMonth, fmtBirthDate, dataUrlSize } from "@/lib/recruitment";
import { FOCUS, BTN, BTN_VARIANTS } from "../shared";
import type { PreviewItem } from "../shared";
import { SectionCard, Fact, Lightbox } from "../ui";

export function ProfileTab({ app }: { app: JobApplication }) {
  const [preview, setPreview] = useState<PreviewItem | null>(null);
  const closePreview = useCallback(() => setPreview(null), []);

  const dlName = app.fullName.replace(/\s+/g, "_");
  const experience = app.yearsOfExperience === "Fresh" ? "Fresh graduate" : `${app.yearsOfExperience} yr${Number(app.yearsOfExperience) === 1 ? "" : "s"}`;
  const hobbies = app.hobbies ? app.hobbies.split(",").map(h => h.trim()).filter(Boolean) : [];
  const isPdf = !!app.cvData?.startsWith("data:application/pdf");

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <SectionCard icon={User} title="Personal Information">
        <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
          <Fact label="Date of birth" value={fmtBirthDate(app.birthDate)} />
          <Fact label="Gender" value={app.gender} />
          <Fact label="Marital status" value={app.maritalStatus} />
          {app.gender === "Male" && <Fact label="Military service" value={app.militaryStatus} />}
          <Fact label="Address" value={app.address} full />
        </dl>
      </SectionCard>

      <SectionCard icon={GraduationCap} title="Professional Details">
        <div className="mb-5 grid grid-cols-3 gap-2">
          {([
            ["Experience", experience],
            ["Degree", app.qualification],
            ["GPA", app.gpa],
          ] as [string, string | undefined][]).map(([label, value]) => (
            <div key={label} className="rounded-lg bg-slate-50 px-2 py-3 text-center dark:bg-slate-900">
              <p className="truncate text-[15px] font-semibold text-slate-900 dark:text-white" title={value}>{value || "—"}</p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{label}</p>
            </div>
          ))}
        </div>
        <dl className="grid grid-cols-1 gap-y-5">
          <Fact label="University" value={app.university} />
          <Fact label="Certificates & courses" value={app.certificates} />
          {app.howDidYouHear && <Fact label="How they heard about us" value={app.howDidYouHear} />}
          <Fact
            label="Hobbies"
            value={hobbies.length > 0 ? (
              <span className="flex flex-wrap gap-1.5">
                {hobbies.map(h => (
                  <span key={h} className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-800 dark:text-brand-300">{h}</span>
                ))}
              </span>
            ) : undefined}
          />
        </dl>
      </SectionCard>

      <div className="xl:col-span-2">
        <SectionCard icon={Briefcase} title="Work Experience">
          {app.workExperience && app.workExperience.length > 0 ? (
            <ol className="relative ml-1.5 space-y-6 border-l border-slate-200 pl-6 dark:border-slate-700">
              {app.workExperience.map((w, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2 border-brand-700 bg-white ring-4 ring-white dark:border-brand-300 dark:bg-brand-950 dark:ring-brand-950" aria-hidden="true" />
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{w.jobTitle || "—"}</h4>
                    <span className="text-sm text-slate-400">at</span>
                    <span className="text-sm font-medium text-brand-700 dark:text-brand-300">{w.companyName || "—"}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {fmtMonth(w.from) || "?"} – {fmtMonth(w.to) || "Present"}
                    </span>
                  </div>
                  {w.responsibilities
                    ? <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">{w.responsibilities}</p>
                    : <p className="mt-1.5 text-sm text-slate-400">—</p>}
                </li>
              ))}
            </ol>
          ) : (
            <div className="flex flex-col items-center rounded-lg border border-dashed border-slate-200 py-8 text-center dark:border-slate-700">
              <Briefcase className="h-6 w-6 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">No work experience listed</p>
              <p className="mt-0.5 text-xs text-slate-500">{app.yearsOfExperience === "Fresh" ? "The candidate applied as a fresh graduate." : "The candidate didn't add any previous positions."}</p>
            </div>
          )}
        </SectionCard>
      </div>

      <div className="xl:col-span-2">
        <SectionCard icon={FileText} title="Documents">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <div className="lg:col-span-3">
              <p className="mb-3 text-xs font-medium text-slate-500 dark:text-slate-400">National ID</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <SensitiveImageCard
                  src={app.idFrontData}
                  label="Front side"
                  filename={`${dlName}_ID_front`}
                  onView={() => setPreview({ src: app.idFrontData!, title: "National ID — Front", filename: `${dlName}_ID_front` })}
                />
                <SensitiveImageCard
                  src={app.idBackData}
                  label="Back side"
                  filename={`${dlName}_ID_back`}
                  onView={() => setPreview({ src: app.idBackData!, title: "National ID — Back", filename: `${dlName}_ID_back` })}
                />
              </div>
            </div>

            <div className="lg:col-span-2">
              <p className="mb-3 text-xs font-medium text-slate-500 dark:text-slate-400">Resume / CV</p>
              {app.cvData ? (
                <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                      <FileText className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white" title={app.cvFileName}>{app.cvFileName || "CV"}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {dataUrlSize(app.cvData)} · Uploaded {friendlyDate(app.submittedAt.slice(0, 10))}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    {isPdf ? (
                      <button onClick={() => setPreview({ src: app.cvData!, title: app.cvFileName || "CV", filename: app.cvFileName || `${dlName}_CV` })} className={`${BTN} ${BTN_VARIANTS.secondary}`}>
                        <Eye className="h-4 w-4" /> Preview
                      </button>
                    ) : <span />}
                    <a href={app.cvData} download={app.cvFileName || `${dlName}_CV`} className={`${BTN} ${BTN_VARIANTS.primary}`}>
                      <Download className="h-4 w-4" /> Download
                    </a>
                  </div>
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-400 dark:border-slate-700">— No CV uploaded</p>
              )}
            </div>
          </div>
        </SectionCard>
      </div>

      {preview && <Lightbox preview={preview} onClose={closePreview} />}
    </div>
  );
}

export function SensitiveImageCard({ src, label, filename, onView }: { src?: string; label: string; filename: string; onView: () => void }) {
  const [revealed, setRevealed] = useState(false);

  if (!src) {
    return (
      <div className="grid aspect-[16/10] place-items-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400 dark:border-slate-700">
        <span>{label}: —</span>
      </div>
    );
  }

  return (
    <figure className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
      <div className="group relative aspect-[16/10] overflow-hidden bg-slate-100 dark:bg-slate-900">
        <img
          src={src}
          alt={revealed ? `National ID ${label.toLowerCase()}` : ""}
          className={`h-full w-full object-cover transition duration-300 ${revealed ? "" : "scale-110 blur-xl"}`}
        />
        {!revealed ? (
          <button
            onClick={() => setRevealed(true)}
            aria-label={`Reveal National ID ${label.toLowerCase()}`}
            className={`absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-slate-900/40 text-white ${FOCUS}`}
          >
            <Lock className="h-5 w-5" />
            <span className="text-sm font-semibold">Click to reveal</span>
            <span className="text-xs text-white/80">Sensitive document</span>
          </button>
        ) : (
          <div
            onClick={onView}
            className="absolute inset-0 flex cursor-zoom-in items-center justify-center gap-2 bg-slate-900/0 opacity-0 transition group-hover:bg-slate-900/45 group-hover:opacity-100 focus-within:bg-slate-900/45 focus-within:opacity-100"
          >
            <button onClick={e => { e.stopPropagation(); onView(); }} className={`${BTN} bg-white text-slate-800 hover:bg-slate-100`}>
              <Eye className="h-4 w-4" /> View
            </button>
            <a href={src} download={filename} onClick={e => e.stopPropagation()} className={`${BTN} bg-white text-slate-800 hover:bg-slate-100`}>
              <Download className="h-4 w-4" /> Download
            </a>
          </div>
        )}
      </div>
      <figcaption className="flex items-center justify-between border-t border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-brand-950">
        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
        {revealed && (
          <button onClick={() => setRevealed(false)} aria-label={`Hide National ID ${label.toLowerCase()}`} className={`flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 ${FOCUS}`}>
            <EyeOff className="h-3.5 w-3.5" /> Hide
          </button>
        )}
      </figcaption>
    </figure>
  );
}
