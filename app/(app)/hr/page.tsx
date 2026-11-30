import { Users } from "lucide-react";
import { HRWorkspace } from "@/components/hr-workspace";

export default function HRPage() {
  return (
    <div className="pb-8">
      <header className="mb-8 flex flex-col gap-5 border-b border-slate-200/80 pb-6 dark:border-slate-800 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#0B4F4B] dark:text-[#8FD4C6]">
            <Users className="h-3.5 w-3.5" /> Human Resources
          </div>
          <h1 className="text-3xl font-semibold tracking-[-0.04em] text-slate-950 dark:text-white sm:text-4xl">
            HR Management
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">
            Employees, office settings, public holidays, announcements, and HR approvals.
          </p>
        </div>
      </header>

      <HRWorkspace />
    </div>
  );
}
