"use client";

import { describeIssue, MIN_LENGTH, scorePassword } from "@/lib/password-policy";

/** Optional initial password with strength meter. Blank = the employee sets their own on the welcome page. */
export function PasswordField({ value, onChange, showPw, onToggleShow }: {
  value: string;
  onChange: (password: string) => void;
  showPw: boolean;
  onToggleShow: () => void;
}) {
  const pwStrength = value ? scorePassword(value) : null;
  return (
    <div>
      <label className="mb-1 block text-xs font-semibold text-slate-500">Initial password (optional)</label>
      <div className="relative">
        <input value={value} onChange={e => onChange(e.target.value)}
          type={showPw ? "text" : "password"}
          placeholder="Leave blank — candidate sets their own on the welcome page"
          className="w-full rounded-xl border border-brand-100 px-3 py-2 pr-9 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
        <button type="button" onClick={onToggleShow}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
          {showPw
            ? <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
            : <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          }
        </button>
      </div>
      {pwStrength && (
        <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Strength</p>
            <p className="text-[10px] font-semibold text-slate-700 dark:text-slate-200">{pwStrength.label}</p>
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className={`h-full transition-all ${
                pwStrength.score <= 1 ? "bg-rose-500" :
                pwStrength.score === 2 ? "bg-amber-500" :
                pwStrength.score === 3 ? "bg-lime-500" : "bg-emerald-500"
              }`}
              style={{ width: `${(pwStrength.score / 4) * 100}%` }}
            />
          </div>
          {pwStrength.issues.length > 0 ? (
            <ul className="mt-1.5 space-y-0.5 text-[10px] text-slate-500 dark:text-slate-400">
              {pwStrength.issues.map(k => <li key={k}>• {describeIssue(k)}</li>)}
            </ul>
          ) : (
            <p className="mt-1.5 text-[10px] text-emerald-700 dark:text-emerald-400">Meets requirements (min {MIN_LENGTH} chars, upper + lower + digit).</p>
          )}
        </div>
      )}
      <p className="mt-1 text-[11px] text-slate-400">The password is stored as a one-way hash. HR never sees it.</p>
    </div>
  );
}
