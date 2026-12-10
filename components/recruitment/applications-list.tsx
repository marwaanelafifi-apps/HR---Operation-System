"use client";

import { ClipboardList, Eye, Search, User } from "lucide-react";
import { friendlyDate } from "@/lib/format";
import type { JobApplication, ApplicationStatus } from "@/lib/job-applications-store";
import { STATUS_COLORS, ALL_STATUSES } from "./shared";
import { ScreeningStars } from "./screening-stars";

// ── Applications list ────────────────────────────────────────────────────────

export function ApplicationsTab({
  apps, statusFilter, onStatusFilter, positionFilter, onPositionFilter, positions, search, onSearch, onSelect,
}: {
  apps: JobApplication[];
  statusFilter: ApplicationStatus | "All";
  onStatusFilter: (s: ApplicationStatus | "All") => void;
  positionFilter: string;
  onPositionFilter: (p: string) => void;
  positions: string[];
  search: string;
  onSearch: (s: string) => void;
  onSelect: (a: JobApplication) => void;
}) {
  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20"
            placeholder="Search by name, email, phone, or job title..."
            value={search}
            onChange={e => onSearch(e.target.value)}
          />
        </div>
        {positions.length > 1 && (
          <select
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700"
            value={positionFilter}
            onChange={e => onPositionFilter(e.target.value)}
          >
            <option value="All">All Positions</option>
            {positions.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        )}
        <select
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700"
          value={statusFilter}
          onChange={e => onStatusFilter(e.target.value as ApplicationStatus | "All")}
        >
          <option value="All">All Statuses</option>
          {ALL_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Table */}
      {apps.length === 0 ? (
        <div className="rounded-xl bg-white py-16 text-center shadow-sm">
          <ClipboardList className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-500">No applications found</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Applicant</th>
                <th className="px-4 py-3">Position</th>
                <th className="px-4 py-3">Experience</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">CV Score</th>
                <th className="px-4 py-3">Applied</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {apps.map(app => (
                <tr key={app.id} className="border-b border-slate-50 transition hover:bg-slate-50 cursor-pointer" onClick={() => onSelect(app)}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {app.photoData ? (
                        <img src={app.photoData} alt="" className="h-9 w-9 rounded-full object-cover" />
                      ) : (
                        <div className="grid h-9 w-9 place-items-center rounded-full bg-slate-100">
                          <User className="h-4 w-4 text-slate-400" />
                        </div>
                      )}
                      <div>
                        <div className="font-semibold text-slate-900">{app.fullName}</div>
                        <div className="text-[11px] text-slate-400">{app.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{app.jobTitle}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {app.yearsOfExperience === "Fresh" ? "Fresh" : `${app.yearsOfExperience} yr${app.yearsOfExperience === 1 ? "" : "s"}`}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_COLORS[app.status]}`}>
                      {app.status}
                    </span>
                  </td>
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <ScreeningStars appId={app.id} score={app.screeningScore} decision={app.screeningDecision} />
                  </td>
                  <td className="px-4 py-3 text-slate-500 text-xs">{friendlyDate(app.submittedAt.slice(0, 10))}</td>
                  <td className="px-4 py-3 text-center">
                    <button onClick={e => { e.stopPropagation(); onSelect(app); }} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-700">
                      <Eye className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
