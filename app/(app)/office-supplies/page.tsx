import { Package } from "lucide-react";
import { OfficeSuppliesWorkspace } from "@/components/office-supplies-workspace";

export default function OfficeSuppliesPage() {
  return (
    <div className="pb-4">
      <header className="mb-6 border-b border-slate-200/80 pb-5 dark:border-slate-800">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-700 dark:text-brand-300">
          <Package className="h-3.5 w-3.5" /> Operations
        </div>
        <h1 className="text-3xl font-semibold tracking-[-0.04em] text-slate-950 dark:text-white sm:text-4xl">
          Office Supplies
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">
          Request supplies you need. Management reviews and fulfills approved requests.
        </p>
      </header>
      <OfficeSuppliesWorkspace />
    </div>
  );
}
