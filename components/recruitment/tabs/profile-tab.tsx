"use client";

import { Briefcase } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Timeline, TimelineItem } from "@/components/ui/timeline";
import { fmtEGPFull, fmtWeekdayDateYear } from "@/lib/format";
import { experienceLabel, fmtBirthDate, fmtMonth } from "@/lib/recruitment";
import type { JobApplication } from "@/lib/job-applications-store";
import { CandidatePhoto } from "../shared";
import { ScreeningStars } from "../screening-stars";
import { Fact, FactGrid, Panel } from "../ui";
import { DocumentsPanel } from "./documents-panel";

function KeyFact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-md border border-border px-3 py-2.5">
      <p className="text-xs font-medium text-muted">{label}</p>
      <div className="mt-1 break-words text-base font-semibold text-primary">{children}</div>
    </div>
  );
}

export function ProfileTab({ app }: { app: JobApplication }) {
  const hobbies = app.hobbies ? app.hobbies.split(",").map(h => h.trim()).filter(Boolean) : [];

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {/* Summary: the facts HR decides on, at a glance. */}
      <section aria-labelledby="summary-h" className="rounded-lg border border-border bg-surface-card p-4 shadow-sm sm:p-5 xl:col-span-2">
        <h3 id="summary-h" className="sr-only">Summary</h3>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <CandidatePhoto app={app} size="lg" className="hidden sm:grid" />
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 lg:grid-cols-4">
            <KeyFact label="Experience">{experienceLabel(app.yearsOfExperience)}</KeyFact>
            <KeyFact label="Qualification">{app.qualification || "—"}</KeyFact>
            <KeyFact label="GPA"><span className="tabular-nums">{app.gpa || "—"}</span></KeyFact>
            <KeyFact label="CV score">
              <ScreeningStars appId={app.id} applicant={app.fullName} score={app.screeningScore} decision={app.screeningDecision} size="md" />
            </KeyFact>
          </div>
        </div>
        {(app.status === "Accepted" || app.status === "Rejected") && (
          <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 border-t border-border pt-4 sm:grid-cols-3">
            {app.status === "Accepted" ? (
              <>
                <Fact label="Start date" value={app.startDate ? fmtWeekdayDateYear(app.startDate) : undefined} />
                <Fact label="Agreed salary" value={app.agreedSalary ? <span className="tabular-nums">{fmtEGPFull(app.agreedSalary)} / month</span> : undefined} />
                <Fact label="Note to candidate" value={app.finalFeedback} />
              </>
            ) : (
              <Fact label="Rejection reason" value={app.rejectedReason ?? app.finalFeedback} full />
            )}
          </dl>
        )}
      </section>

      <Panel title="Personal information">
        <FactGrid>
          <Fact label="Date of birth" value={fmtBirthDate(app.birthDate)} />
          <Fact label="Gender" value={app.gender} />
          <Fact label="Marital status" value={app.maritalStatus} />
          {app.gender === "Male" && <Fact label="Military service" value={app.militaryStatus} />}
          <Fact label="Address" value={app.address} full />
        </FactGrid>
      </Panel>

      <Panel title="Professional details">
        <FactGrid>
          <Fact label="Job applied for" value={app.jobTitle} />
          <Fact label="Freelance" value={app.isFreelance ? "Yes" : "No"} />
          <Fact label="University" value={app.university} />
          <Fact label="How they heard about us" value={app.howDidYouHear} />
          <Fact label="Certificates and courses" value={app.certificates} full />
          <Fact label="Hobbies" full value={hobbies.length > 0 ? (
            <span className="flex flex-wrap gap-1.5">
              {hobbies.map(h => <span key={h} className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-900 dark:text-brand-300">{h}</span>)}
            </span>
          ) : undefined} />
        </FactGrid>
      </Panel>

      <Panel title="Work experience" className="xl:col-span-2">
        {app.workExperience?.length ? (
          <Timeline className="ml-2">
            {app.workExperience.map((w, i) => (
              <TimelineItem key={i} title={`${w.jobTitle || "—"} · ${w.companyName || "—"}`} time={`${fmtMonth(w.from) || "?"} – ${fmtMonth(w.to) || "Present"}`}>
                {w.responsibilities ? <p className="whitespace-pre-wrap leading-6">{w.responsibilities}</p> : <p className="text-muted">—</p>}
              </TimelineItem>
            ))}
          </Timeline>
        ) : (
          <EmptyState
            className="py-6"
            icon={<Briefcase className="h-6 w-6" aria-hidden />}
            title="No work experience listed"
            description={app.yearsOfExperience === "Fresh" ? "The candidate applied as a fresh graduate." : "The candidate didn't add any previous positions."}
          />
        )}
      </Panel>

      <DocumentsPanel app={app} />
    </div>
  );
}
