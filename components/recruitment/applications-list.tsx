"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { friendlyDate } from "@/lib/format";
import { localDayOf, yearsLabel, type ApplicationSort, type ApplicationSortKey } from "@/lib/recruitment";
import { cn } from "@/lib/utils";
import type { JobApplication } from "@/lib/job-applications-store";
import { AppStatusPill, CandidatePhoto, DueChipPill } from "./shared";
import { ScreeningStars } from "./screening-stars";

function SortHead({ label, col, sort, onSort, className }: {
  label: string; col: ApplicationSortKey; sort: ApplicationSort; onSort: (k: ApplicationSortKey) => void; className?: string;
}) {
  const active = sort.key === col;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead className={className} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => onSort(col)}
        className="-mx-1 inline-flex items-center gap-1 whitespace-nowrap rounded-sm px-1 uppercase tracking-wide hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
        {label}
        <Icon className={cn("h-3.5 w-3.5", !active && "opacity-40")} aria-hidden />
      </button>
    </TableHead>
  );
}

/** Table from 1024 px (sortable headers), cards below. The applicant name is the keyboard target; the whole row also opens. */
export function ApplicationsList({ apps, onOpen, sort, onSort }: {
  apps: JobApplication[];
  onOpen: (app: JobApplication) => void;
  sort: ApplicationSort;
  onSort: (k: ApplicationSortKey) => void;
}) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-lg border border-border bg-surface-card shadow-sm lg:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <SortHead label="Applicant" col="applicant" sort={sort} onSort={onSort} />
              <SortHead label="Job title" col="job" sort={sort} onSort={onSort} />
              <SortHead label="Experience" col="experience" sort={sort} onSort={onSort} />
              <SortHead label="Status" col="status" sort={sort} onSort={onSort} />
              <SortHead label="CV score" col="score" sort={sort} onSort={onSort} />
              <SortHead label="Applied" col="applied" sort={sort} onSort={onSort} />
              <TableHead className="w-10"><span className="sr-only">Open</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {apps.map(app => (
              <TableRow key={app.id} className="cursor-pointer" onClick={() => onOpen(app)}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <CandidatePhoto app={app} />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={e => { e.stopPropagation(); onOpen(app); }}
                        className="block max-w-[16rem] truncate text-left font-semibold text-primary hover:text-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                      >
                        {app.fullName}
                      </button>
                      <p className="max-w-[16rem] truncate text-xs text-muted">{app.email}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-secondary">{app.jobTitle}</TableCell>
                <TableCell className="tabular-nums text-secondary">{yearsLabel(app.yearsOfExperience)}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <AppStatusPill status={app.status} />
                    <DueChipPill app={app} />
                  </div>
                </TableCell>
                <TableCell onClick={e => e.stopPropagation()}>
                  <ScreeningStars appId={app.id} applicant={app.fullName} score={app.screeningScore} decision={app.screeningDecision} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-secondary">{friendlyDate(localDayOf(app.submittedAt))}</TableCell>
                <TableCell><ChevronRight aria-hidden className="h-4 w-4 text-muted" /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="space-y-2 lg:hidden">
        {apps.map(app => (
          <li key={app.id} className="rounded-lg border border-border bg-surface-card p-3 shadow-sm">
            <button type="button" onClick={() => onOpen(app)} className="flex w-full min-w-0 items-start gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
              <CandidatePhoto app={app} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="truncate font-semibold text-primary"><bdi>{app.fullName}</bdi></span>
                  <AppStatusPill status={app.status} />
                  <DueChipPill app={app} />
                </span>
                <span className="mt-0.5 block truncate text-sm text-secondary">{app.jobTitle} · {yearsLabel(app.yearsOfExperience)}</span>
                <span className="mt-0.5 block text-xs text-muted">Applied {friendlyDate(localDayOf(app.submittedAt))}</span>
              </span>
              <ChevronRight aria-hidden className="mt-1 h-4 w-4 shrink-0 text-muted" />
            </button>
            <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
              <span className="text-xs font-medium text-muted">CV score</span>
              <ScreeningStars appId={app.id} applicant={app.fullName} score={app.screeningScore} decision={app.screeningDecision} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
