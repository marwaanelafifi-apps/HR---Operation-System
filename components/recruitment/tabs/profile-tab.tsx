"use client";

import { Briefcase } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Timeline, TimelineItem } from "@/components/ui/timeline";
import { fmtEGPFull, fmtWeekdayDateYear } from "@/lib/format";
import { experienceLabel, fmtBirthDate, fmtMonth } from "@/lib/recruitment";
import type { JobApplication } from "@/lib/job-applications-store";
import { ScreeningStars } from "../screening-stars";
import { Fact, FactGrid, Panel } from "../ui";
import { CvFile, IdPanel } from "./documents-panel";

function KeyFact({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="min-w-0 py-1 lg:px-4 lg:first:pl-0">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-1 break-words text-base font-semibold text-primary">{children}</dd>
      {hint && <dd className="mt-0.5 text-xs text-muted">{hint}</dd>}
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
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-4 lg:divide-x lg:divide-border">
          <KeyFact label="Experience">{experienceLabel(app.yearsOfExperience)}</KeyFact>
          <KeyFact label="Qualification">{app.qualification || "—"}</KeyFact>
          <KeyFact label="GPA"><span className="tabular-nums">{app.gpa || "—"}</span></KeyFact>
          <KeyFact label="CV score" hint="4–5 pass · 2–3 hold · 1 reject">
            <ScreeningStars appId={app.id} applicant={app.fullName} score={app.screeningScore} decision={app.screeningDecision} size="md" />
          </KeyFact>
        </dl>
        <div className="mt-4"><CvFile app={app} /></div>
        {(app.status === "Accepted" || app.status === "Rejected") && (
          <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 border-t border-border pt-4 sm:grid-cols-3">
            {app.status === "Accepted" ? (
              <>
                <Fact label="Start date" value={app.startDate ? fmtWeekdayDateYear(app.startDate) : undefined} />
                <Fact label="Agreed salary" value={app.agreedSalary ? <span className="tabular-nums">{fmtEGPFull(app.agreedSalary)} / month</span> : undefined} />
                <Fact label="Note to candidate" value={app.finalFeedback} />
              </>
            ) : (
              <Fact label="Rejection reason (internal record)" value={app.rejectedReason ?? app.finalFeedback} full />
            )}
          </dl>
        )}
      </section>

      <Panel title="Work experience">
        {app.workExperience?.length ? (
          <Timeline className="ml-2">
            {app.workExperience.map((w, i) => (
              <TimelineItem key={i} title={`${w.jobTitle || "—"} · ${w.companyName || "—"}`} time={`${fmtMonth(w.from) || "?"} – ${fmtMonth(w.to) || "Present"}`}>
                {w.responsibilities ? <p dir="auto" className="whitespace-pre-wrap leading-6 text-start">{w.responsibilities}</p> : <p className="text-muted">—</p>}
              </TimelineItem>
            ))}
          </Timeline>
        ) : (
          <EmptyState
            className="py-6"
            icon={<Briefcase className="h-6 w-6" aria-hidden />}
            title="No work experience listed"
            description={experienceLabel(app.yearsOfExperience) === "Fresh graduate" ? "The candidate applied as a fresh graduate." : "The candidate didn't add any previous positions."}
          />
        )}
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

      <Panel title="Personal information">
        <FactGrid>
          <Fact label="Date of birth" value={fmtBirthDate(app.birthDate)} />
          <Fact label="Gender" value={app.gender} />
          <Fact label="Marital status" value={app.maritalStatus} />
          {app.gender === "Male" && <Fact label="Military service" value={app.militaryStatus} />}
          <Fact label="Address" value={app.address} full />
        </FactGrid>
      </Panel>

      <IdPanel app={app} />
    </div>
  );
}
