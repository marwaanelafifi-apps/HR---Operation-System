import Link from "next/link";
import { ShieldOff } from "lucide-react";

/** Shown by the app shell when the active role may not open the current route (see lib/access.ts). */
export function NoAccess({ role }: { role: string }) {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-2xl border border-brand-100 bg-white p-10 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900">
      <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 dark:bg-brand-800">
        <ShieldOff className="h-6 w-6 text-brand-700 dark:text-brand-300" aria-hidden />
      </div>
      <h1 className="text-lg font-semibold text-slate-900 dark:text-white">No access</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
        This page isn&apos;t available for your role ({role}). If you need it for your work, ask your manager or HR.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/40 focus-visible:ring-offset-2"
      >
        Back to Home
      </Link>
    </div>
  );
}
