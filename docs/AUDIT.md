# OpsHub — Phase 0 Audit

_Date: 2026-12-05 · Scope: whole repo (`app/`, `components/`, `lib/`) · No code was changed in this phase._

**How this was produced**
- I read the code directly and used grep metrics, plus the Impeccable `audit` workflow. The bundled `impeccable detect` scan ran over `components/` and `app/`.
- I could not view rendered screens: this session has no browser tool. The UX ratings in §8 are based on code evidence (markup, classes, states). The first redesign phase should verify them on screen at 375 px and 1440 px.
- File:line references are from commit `28c06db`.

**Baseline (unchanged code)**

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ 0 errors |
| `npm run lint` | ✅ 0 errors, **80 warnings** (50 unused vars, 11 exhaustive-deps, 7 `<img>`, 3 unused expressions) |
| `npm run build` | ✅ passes. Every route logs **“Unsupported metadata viewport”** (~40 warnings) from `app/layout.tsx` |
| `impeccable detect` | 6 findings. 1 is real (`border-l-4` side-tab in `app/exam/[token]/page.tsx:333`), 1 is advisory (`animate-bounce` in `app-shell.tsx:473`), and 4 are false positives (gray-on-color in `ui/button.tsx` / `ui/badge.tsx`, where the detector merged classes from different variants) |
| Tests | None |

---

## 1. Health score (Impeccable audit)

| # | Dimension | Score | Key finding |
|---|---|---|---|
| 1 | Accessibility | **1/4** | Pinch-zoom is disabled (`user-scalable=no`). The muted text colour `text-slate-400` (881 uses) is 2.56:1 on white. About 178 `<label>`s are not linked to their input. 77 clickable `div`/`tr`/`span` elements. Only 4 of about 61 modals have `role="dialog"` |
| 2 | Performance | **3/4** | Bundles are reasonable (103 kB shared; `/hr` is the largest at 216 kB). `loadEmployees()` writes to storage while reading. Large monolith client components re-render as a whole |
| 3 | Theming | **1/4** | No design tokens. 2,618 hard-coded hex values (`#0B4F4B` ×1030, `#DCE9E6` ×641). 81 purple/violet/indigo classes. Two different "brand hover" colours (`#093E3B` and `#063C39`). The `Card` primitive uses `slate-200` while the rest of the app uses `#DCE9E6` |
| 4 | Responsive | **2/4** | Tables are mostly wrapped in `overflow-x-auto`. 349 uses of `text-[10px]`/`text-[11px]`. Several workspaces have 0 breakpoint classes (`hr-workspace`, `office-supplies`, `all-requests`) |
| 5 | Implementation integrity | **1/4** | 17 different `<h1>` styles. Each file defines its own Modal, TabBar, StatusBadge, Field and Stat. A legacy template with fake data is still routed. Some UI claims behaviour that doesn't exist (see C-4, H-1, H-6) |
| | **Total** | **8/20 — Poor** | The product logic is rich, but the UI layer has no shared system and access control is incomplete |

**Implementation integrity verdict: FAIL.** The domain stores in `lib/*` are coherent and product-specific: deals and commission math, deductions, recruitment pipeline, Lead Ask. The UI is not. Each workspace is its own design system: its own modal shell, tab bar, badge palette, heading scale and spacing. Two unrelated legacy templates (`page-kit.tsx` and `crm-workspace.tsx`) are still routable.

---

## 2. Known findings: confirmed or refuted

| Claim from brief | Verdict | Evidence |
|---|---|---|
| `deals-workspace.tsx` ~L529 hard-codes `currentUserId="ahmed-khalil"` | **Confirmed, and worse** | L529, L537 (`currentUserName="Ahmed Khalil"`), and L578 uses `"ahmed-khalil"` as a fallback in `CreateDealFromLead`. Every deal created or edited from `/deals` is attributed to Ahmed Khalil, whoever is logged in |
| `admin-panel.tsx` ~L1071–1103 hard-codes employee ids | **Confirmed** | `DEMO_TODAY_ATTENDANCE` (L1069–1073) holds made-up check-in times for 3 ids. `getCheckInOut` (L1103) shows real attendance only for `ahmed-khalil`. L1086 reads `localStorage` directly and builds the attendance key itself instead of using `lib/attendance-store` |
| `hasUserAccount` auto-migration: check every consumer | **Confirmed bug** | See C-5. Consumers: `employees-store.ts:272` (login gate), `admin-panel.tsx:2105/2108` (Users-tab name picker), `admin-panel.tsx:2001/2014/2025` (writers). `employee-profile.tsx:312` and `notifications.ts:251` already work around the stale flag by checking `hasLoginCredential` instead |
| Deals have no role-based visibility | **Confirmed, and worse** | `/deals` and `/sales-target` are not in the sidebar, so the shell's access guard never runs for them (C-1). A Broker can open `/deals` and see every deal with every person's commission |
| Plaintext `password` still stored/back-filled | **Confirmed** | `mock-data.ts:5` ships `password: "admin2024"` for the CEO in the client JS bundle. `employees-store.ts:85-88` writes the plaintext back whenever no hash exists. Hashing (PBKDF2-SHA256, 100k iterations, constant-time compare) is sound. Safe path in C-3 |
| `MeetingForm` after-hours guard disabled | **Refuted: it is ON** | `crm-tasks-workspace.tsx:842-847` computes `isAfterHours` from `loadWorkSchedule()` and L869 blocks the form. CLAUDE.md is out of date |
| `OutsideMeetingForm` min date set for testing | **Confirmed, still "today"** | `outside-meeting-form.tsx:278` uses `min={todayDate()}`. `tomorrowDate` (L40) is dead code behind an `eslint-disable`. Both helpers use UTC (H-4), so between 00:00 and ~02:59 Cairo time "today" is yesterday. **Resolved (Phase 5b B3):** today (local date) is the final minimum; same-day requests stay allowed |
| `page-kit.tsx` has fake data and powers 7 routes | **Confirmed, with one exception** | `/notifications` (`NotificationsPage`) is real and live. The other 6 routes show mock data. `/settings` is dangerous (C-2). Disposition in §4 |
| Local helper re-implementations | **Confirmed** | `fmtDate` ×8, `fmtTime` ×6, `friendlyDate` ×3, plus local `todayISO`/`todayDate`/`today()`, `uid` ×2, `initials` ×4, `relTime`, `timeAgo`, `fmtDateTime`. Table in §5 |
| ~43 modals / 500+ buttons / 240 inputs / 59 selects / 22 tables | **Confirmed, modal count higher** | `fixed inset-0`: **61**. `<button>`: 504. `<input>`: 240. `<select>`: 59. `<textarea>`: 43. `<table>`: 22. `<Button>` (shared): 202 |
| Overlapping routes; "HR & Attendance" → `/requests/excuse` | **Confirmed** | IA proposal in §9 |
| Repeated direct `localStorage` in components | **Confirmed (19 calls)** | `employee-profile.tsx:101-117` has an inline equipment store. `app-shell.tsx:305/319` and `page-kit.tsx:67/81` duplicate notification read-state. `home-dashboard.tsx:438/455`, `leads-workspace.tsx:1744/1959`, `admin-panel.tsx:1086`, `page-kit.tsx:25/119` |
| Files over ~1,000 lines | **Confirmed** | leads 3,180 · job-applications 2,710 · admin-panel 2,640 · crm-performance 2,070 · crm-tasks 1,994 · home-dashboard 1,215 · crm-workspace 1,202 · app-shell 1,120 · employee-profile 1,044. Split plans in §6 |
| 41 `any`/`@ts-ignore`/`eslint-disable` | **Confirmed (42)** | 21 exhaustive-deps disables, 6 `no-img-element`, 5 `no-explicit-any`, 2 unused-vars, 2 jsx-a11y, 1 no-console. `any` is limited to `app/tracking/[id]/page.tsx` (Leaflet globals). No `@ts-ignore` |
| 6 `alert/confirm/prompt` | **Confirmed (5 real + 1 shadow)** | `admin-panel.tsx:116` (confirm), `:2231` (alert claiming a reset link was sent), `employee-profile.tsx:70` (alert), `job-applications-workspace.tsx:475` (confirm), `office-supplies-workspace.tsx:275` (confirm). `leads-workspace.tsx:119` defines a local `confirm()` that shadows the global |
| Hard-coded hex / purple classes | **Confirmed** | 2,618 hex literals in TSX. Purple/violet/indigo/fuchsia ×81 in 14 files, worst `job-applications` (10) and `apply/status` (6) |
| No font in `app/layout.tsx`; no tests | **Confirmed** | Falls back to Tailwind's system font stack. Arabic text renders in whatever font the OS provides. No test runner installed |

---

## 3. Prioritized findings

Severity: **Critical** = security, data exposure or wrong data. **High** = broken or misleading behaviour, or a WCAG A/AA failure across the app. **Medium** = inconsistency or maintainability problem with user impact. **Low** = hygiene.
Effort: **S** < ½ day · **M** ½–2 days · **L** > 2 days.
Items marked 🔒 change logic, a store shape or a storage key, so they need your approval (Hard Rule 2).

### Critical

| ID | Area | File:line | Problem | Recommended fix | Effort |
|---|---|---|---|---|---|
| C-1 🔒 | Access control | `components/app-shell.tsx:485`, `:80-91` | The route guard only protects pages listed in the sidebar. Routes outside the nav are open to every role: `/deals`, `/sales-target`, `/management/requests`, `/management/meetings`, `/settings`, `/crm`, `/attendance`, `/employees`, `/employees/[id]`, `/bookings`, `/field-agents`, `/meetings/[id]`, `/announcements`. A Broker can open `/deals` and read everyone's commission | Add one `ROUTE_ACCESS` map (path prefix → roles or permission) used by both the sidebar and the guard. Deny by default for unknown `(app)` routes. Client-side only until the backend phase, and labelled that way | M |
| C-2 🔒 | Access control / attendance integrity | `components/page-kit.tsx:119` + `lib/office-location.ts:8` | The legacy `/settings` page writes the **real** attendance office key `opshub-demo-company-location` (name and radius), and it has no role guard. Any user can widen the check-in radius | Remove `/settings`. Redirect to `/hr?tab=office-schedule`, where the real editor lives | S |
| C-3 🔒 | Credentials | `lib/mock-data.ts:5`, `lib/employees-store.ts:85-88` | The CEO's plaintext password `admin2024` is in the client bundle, and the back-fill restores plaintext whenever no hash exists. Anyone who opens DevTools can log in as CEO | Safe path: (1) remove `password` from the seed; (2) seed a pre-computed `{passwordHash, passwordSalt, passwordIterations}` and `mustChangePassword: true`, or seed no credential and bootstrap with a one-time welcome token shown in the dev console; (3) delete the back-fill block; (4) a one-time migration hashes any leftover `password` on load and drops the field; (5) remove `password?` from the `Employee` type once the migration flag is set. Keep the login flow unchanged | S–M |
| C-4 🔒 | Data correctness | `components/deals-workspace.tsx:529,537,578` | Deals record "Ahmed Khalil" as the creator whatever the identity is (also breaks CLAUDE.md rule 3) | Pass `useIdentity()` into `DealForm`. Fall back to the current identity, not a literal | S |
| C-5 🔒 | Users / onboarding | `lib/employees-store.ts:82-83`, `admin-panel.tsx:2105-2108`, `:1716`, `job-applications-workspace.tsx:2468` | Every employee with an email gets `hasUserAccount: true` on the next load. Employees created in HR or through Recruitment onboarding have an email, so they **disappear from the Users-tab "link existing employee" picker**. Only the `?linkEmployee=` deep link still reaches them. The login gate (`:272`) also depends on this stale flag | Drop the email-based migration. Derive "has account" from `hasLoginCredential(emp)` everywhere (as `employee-profile` and `notifications` already do). Keep `hasUserAccount` only as an explicit "linked by admin" marker, or retire it with a migration flag | S |
| C-6 🔒 | Token security | `lib/employees-store.ts:156`, `lib/job-applications-store.ts:206,486` | Welcome tokens (which let someone set a password), application-link tokens and exam tokens come from `Math.random()` / `Date.now()`, which can be predicted | Generate tokens with `crypto.getRandomValues` (or `crypto.randomUUID`) in one `lib/ids.ts`. Keep the existing prefixes so old links still parse | S |
| C-7 🔒 | Account takeover | `app/forgot-password/page.tsx:22-47,119-130` | The **unauthenticated** forgot-password page creates a welcome token and **shows the working reset link on screen** to whoever types a known email. That person can then set the account's password. It also reveals which emails exist ("No account found") and the employee's name | Always show the same neutral message ("If this email has an account, HR will send you a reset link"). Generate the link only from an authenticated admin action (Users tab or employee profile → "Send reset link"), which already exists as `resendWelcomeToken` | S |

### High

| ID | Area | File:line | Problem | Recommended fix | Effort |
|---|---|---|---|---|---|
| H-1 🔒 | Permissions (UI that does nothing) | `lib/permissions-store.ts` vs callers | **8 of 14** permission keys are never checked: `submit_outside_meeting`, `submit_excuse`, `submit_leave`, `approve_outside_meeting`, `approve_excuse`, `view_team_attendance`, `manage_zones`, `unlock_attendance`. Admins can toggle them in Admin → Roles with no effect. The nav uses hard-coded role arrays instead (`app-shell.tsx:27-32`), so custom roles added in the Roles tab can only reach the "*" pages | Either wire each key into the matching guard or action, or hide the unused keys from the Roles UI until they are wired. Then drive nav and route access from permissions instead of role literals (25 hard-coded role comparisons across components) | M |
| H-2 | Accessibility (WCAG 1.4.4) | `app/layout.tsx:7,9` | `maximum-scale=1, user-scalable=no` stops users zooming on mobile. It is also declared twice (metadata plus a raw `<meta>`) and causes the ~40 build warnings | Move it to `export const viewport = { width: "device-width", initialScale: 1 }` and delete the raw `<meta>`. No visual change to Home at 100 % | S |
| H-3 | Accessibility (contrast) | systemic: `text-slate-400` ×881, `text-slate-300` ×233 | Slate-400 is **2.56:1** on white and 2.4:1 on `#F5F8F7`, which fails AA. Both the impeccable agent's token table and CLAUDE.md prescribe it as "meta text". White text on `emerald-500`/`amber-500` badges is 2.5:1 and 2.2:1 | Define a `--text-muted` token at slate-500 (4.76:1) and replace slate-400 for text, keeping it only for icons and borders. ⚠️ This changes Home visually, so I'll ask first | M |
| H-4 🔒 | Date correctness | 21 sites, e.g. `crm-workspace.tsx:54`, `excuse-request-form.tsx:42`, `hr-letter-request-form.tsx:33`, `leads-workspace.tsx:616,890,942`, `outside-meeting-form.tsx:46`, `meetings-workspace.tsx:351`, `attendance-workspace.tsx:571`, `admin-panel.tsx:181`, `lib/hr-requests-store.ts:85,92` | `new Date().toISOString().slice(0,10)` gives the **UTC** date. Cairo is UTC+2/+3, so from 00:00 to ~02:59 these forms default to yesterday and date pickers block today. Elsewhere the code uses the local `todayISO()`, so keys can disagree | Replace them with `todayISO()` / a new `addDaysISO()` from `lib/format.ts`. Keep `toISOString()` only for timestamps | S |
| H-5 🔒 | Data correctness | `lib/deals-store.ts:133` | `SALES_EMPLOYEES` comes from the static `mock-data` list, so new sales hires never show up in Sales Targets, deal party pickers or `crm-performance` (`typeof SALES_EMPLOYEES[0]` is used throughout) | Derive the list from `loadEmployees()` at call time (department = Sales and status Active) | S |
| H-6 | Honest labelling | `app-shell.tsx:449` footer: "Nothing is saved or sent"; `admin-panel.tsx:2231` alert "Password reset link sent" | Data **is** saved (in localStorage) and WhatsApp links **are** opened. Meanwhile the reset alert claims something was sent when nothing was | Footer copy: "Prototype · data is stored in this browser only". Replace the alert with the real welcome-link flow, or label it as a demo | S |
| H-7 | Honest labelling (public links) | `/apply/[token]`, `/exam/[token]`, `/welcome/[token]`, `/apply/status`, `/forgot-password` | These pages read `localStorage`, so links sent to candidates over WhatsApp only work in the browser that created them. On the candidate's phone they show "invalid link", and the UI never says so | Add a visible "Prototype: link opens only on this device" note next to every WA send button until the backend phase | S |
| H-8 | Destructive actions | native dialogs (5 sites) | _Correction (Phase 1): deal delete already has an inline two-step confirm (`deals-workspace.tsx:387-394`), so that part of this finding was wrong._ Native `confirm()`/`alert()` breaks the visual system and keyboard flow | Shared `<ConfirmDialog>` (one already exists in `job-applications-workspace.tsx:971`; promote it) | S |
| H-9 | Accessibility (forms) | ~178 `<label>` without `htmlFor`, 14 `htmlFor` for 337 controls | Screen readers announce most inputs with no name, and clicking a label doesn't focus its field | Shared `<Field label>` primitive that generates an `id` and links it | M (via migration) |
| H-10 | Accessibility (dialogs and keyboard) | 61 `fixed inset-0` overlays, 4 `role="dialog"`, 6 `aria-modal`; 77 click handlers on non-interactive elements (leads ×20) | No focus trap, no focus return, Esc only in some places. Rows that open on click can't be reached by keyboard | One `<Dialog>` primitive (Radix Dialog recommended, ask first) and row actions on real `<button>`/`<a>` elements | L (via migration) |

### Medium

| ID | Area | File:line | Problem | Recommended fix | Effort |
|---|---|---|---|---|---|
| M-1 | Dead code | `components/crm-workspace.tsx` (1,202 lines) → `/crm` | An unlinked, legacy duplicate of Daily Tasks, Requests, Performance and Settings, with its own Card/Input/Btn primitives and a UTC `today()` | Delete. Redirect `/crm` → `/crm/tasks` | S |
| M-2 | Dead code | `components/page-kit.tsx` | 8 of 10 exports are unused. The routed ones show fake data | See §4 route disposition | S |
| M-3 | Dead code | `admin-panel.tsx:773` `MeetingsTab`; `leads-workspace.tsx:109` `IdentityGate`; `crm-performance-workspace.tsx:190` `AdjustmentModal`; `app-shell.tsx:94,112` sound and browser-notification helpers; 50 unused imports/vars | `IdentityGate` (a picker for any employee) still **flashes** on Leads' first render, because `identity` starts as `null` before the effect runs (`:1913`) | Remove. For Leads, initialise identity synchronously from `useIdentity()` | S |
| M-4 | Identity hydration | `identity-context.tsx:7-17`, `identity-store.ts:15-24` | Every user renders as **CEO** for the first client frame (SSR fallback), so management nav and content flash. Effects keyed on `employeeId` run twice, and Leads saves a CEO-derived identity first. CLAUDE.md contradicts itself (Ahmed vs Karim) about the fallback | Expose a `ready` flag from `IdentityProvider`. Render a neutral shell skeleton until it is true | S |
| M-5 | Identity model | `identity-store.ts` vs `employees-store.ts` session | Session (`opshub_session`) and identity (`opshub_current_user_id`) are separate keys. Guards check identity, which any full-access user can switch, and anyone can edit it in DevTools | Fine for the prototype, but document it. In the backend phase the guard must read the session. Make the switcher's banner say "Viewing as X (simulation)" | S |
| M-6 | Store boundaries | 19 direct `localStorage` calls in components (list in §2) | Equipment, onboarding-dismissed, notification-read and leads-identity keys bypass stores, and their change events never fire | Move them into `lib/*-store.ts` modules with `on…Changed` events. No key changes | M |
| M-7 | Side effects in reads | `lib/employees-store.ts:64-92` | `loadEmployees()` migrates and **writes** on every call (dozens per render) | Run migrations once behind a versioned flag (as `demo-seed` already does) | S |
| M-8 | Helper duplication | §5 | Duplicate date, time and initials helpers with slightly different output (`en-GB` vs `en`, with or without year) | Extend `lib/format.ts` (`fmtDate`, `fmtDateLong`, `fmtTime`, `fmtDateTime`, `relTime`, `addDaysISO`, `uid`) and migrate. Keep each call site's current output unless you approve a unified format | M |
| M-9 | Design system | everywhere | 17 different `<h1>` styles. TabBar ×2 (`hr-workspace:30`, `approvals-workspace:20`, plus about 10 inline tab rows). StatusBadge ×5, Stat/StatTile ×4, Field ×3, EmptyState ×3, Modal ×1 (+60 inline). `components/ui/` only holds Button, Badge, Card, Avatar and DatePicker; Card and Badge are used only by `page-kit` | Build the primitive set (Phase 3) and migrate page by page | L |
| M-10 | Brand | 81 purple/violet/indigo classes, 14 files; `deals-workspace.tsx:45`, `admin-panel.tsx:2089,2491`, `crm-history-workspace.tsx:71`, `attendance-workspace.tsx:520`, `crm-performance-workspace.tsx:922` | These are forbidden by the brand rules | Map them to a categorical palette built from the brand teal plus sky, amber, rose and slate | S |
| M-11 | Theming | 2,618 hex literals; button hover `#063C39` vs token `#093E3B`; `Card` border `slate-200` vs `#DCE9E6` | No single source of truth | CSS variables in `globals.css` and Tailwind `theme.extend.colors` (`brand`, `brand-hover`, `surface`, `line`, `muted`…), then a codemod. Values stay identical, so Home doesn't change | M |
| M-12 | Typography | `app/layout.tsx`; 206 `text-[10px]` and 143 `text-[11px]` | No font and no type scale. 10–11 px text is below a comfortable reading size, especially for Arabic script | `next/font` (built in, no new dependency) with a Latin + Arabic pair. Type scale tokens with a 12 px minimum. ⚠️ Affects Home, so I'll ask first | M |
| M-13 | RTL / Arabic | `app/layout.tsx` (`lang="en"`, no `dir`); 3 `dir=` in the whole app; 186 physical `ml/mr/pl/pr/left/right` vs 0 logical | Arabic client names, notes, addresses and voice transcripts sit in LTR boxes, so punctuation and number order break | Phase 1: `dir="auto"` on every free-text input and display of user content. Later: logical properties (`ms/me/ps/pe`) if a full Arabic UI is planned | S → L |
| M-14 | Policy check | `lib/leads-store.ts:115-118,642-648` | Finance and Operations Admin get **full** lead access, including client phone numbers. The "Manager" branch in `getVisibleLeads` can never run, because both manager roles are also full access | Decide the intended policy (see Decisions). Delete the unreachable branch or narrow full access | S |
| M-15 | Hard-coded values | `crm-tasks-workspace.tsx:855` (`employeeRole: "Sales"`) | A meeting logged from Daily Tasks always records its role as "Sales" | Use `identity.employeeRole` | S |

### Low

| ID | Area | File:line | Problem | Fix | Effort |
|---|---|---|---|---|---|
| L-1 | Lint hygiene | 80 warnings | Noise hides real warnings | Clean up during each file's migration | S |
| L-2 | Motion | `app-shell.tsx:473` `animate-bounce`, bell `ring` keyframe; 0 `motion-reduce` | Bounce easing, and no reduced-motion handling | Use `motion-safe:` variants and a calm badge pulse | S |
| L-3 | Slop pattern | `app/exam/[token]/page.tsx:333` `border-l-4` | Detector's "side-tab" | Use a tinted surface and an icon instead | S |
| L-4 | Images | 7 `<img>` (no-img-element) | Base64 data URLs, so `next/image` brings little here | Keep them, and add `loading="lazy"` and `decoding="async"` | S |
| L-5 | Docs drift | `CLAUDE.md` | Says the after-hours guard is disabled (it's on); notifications bell "pending" (it's done); Admin has "6 tabs" (7, with Audit Trail); HR has "5 tabs" (6, with Recruitment); describes an Admin "Meetings tab" (dead code); lead sources differ from `LEAD_SOURCES`; "do not add live authentication", yet a client-side login, password hashing and sessions exist; contradictory default identity | Update CLAUDE.md at the end of Phase 1 | S |
| L-6 | Tests | — | No safety net for commission math, deductions, date helpers or visibility rules | Add a unit runner for `lib/*` (Vitest is a dev dependency, so I'll ask first) | M |

---

## 4. Legacy routes (`page-kit.tsx`) and other duplicate routes

| Route | Linked from | Real equivalent | Recommendation |
|---|---|---|---|
| `/employees` | nowhere (only page-kit itself) | `/hr` → Employees | **Redirect** → `/hr?tab=employees` |
| `/employees/[id]` | page-kit only | `/profile?employeeId=` (HR already links there) | **Redirect** → `/profile?employeeId=[id]` (guarded) |
| `/bookings` | page-kit only | `/meetings` (outside-meeting request) | **Redirect** → `/meetings` |
| `/field-agents` | nowhere | Live tracking: `/tracking/[id]` + All Meetings | **Redirect** → Team Pipeline › Meetings |
| `/settings` | nowhere | HR › Office & Schedule | **Remove + redirect** (C-2) |
| `/notifications` | bell dropdown (`app-shell.tsx:181`) | — (real, live) | **Keep. Rebuild** as its own component (move it out of page-kit) and share read-state with the bell (duplicated today) |
| `/meetings/[id]` | nowhere | `DetailsDialog` in `meetings-workspace.tsx` | **Short term:** redirect → `/meetings`. **Later:** a real detail page on `requests-store`, so notifications can deep-link |
| `/crm` | nowhere | `/crm/tasks` etc. | **Delete** `crm-workspace.tsx`, redirect |
| `/management/requests`, `/management/meetings` | nowhere | Client Lifecycle tabs | **Redirect** → `/client-lifecycle?tab=requests|meetings` |
| `/deals`, `/sales-target` | nowhere | Client Lifecycle tabs | Keep as guarded routes **or** redirect into Client Lifecycle (see IA) |
| `/attendance` | notifications | tab inside `/requests/excuse` | Becomes the canonical "My Attendance" (see IA) |
| `/job-applications`, `/meetings/request` | `/meetings/request` from Home | — | **Keep the redirects** (Home is frozen and links to `/meetings/request`) |

> ⚠️ Home (frozen) links to `/requests/excuse?tab=attendance|excuse|vacation|letter`, `/meetings/request`, `/client-lifecycle`, `/announcements`, `/crm/tasks`, `/crm/requests`, `/leads`, `/meetings` and `/profile`. Every IA change must keep these URLs working, through redirects that keep the `tab` param.

---

## 5. Helper consolidation map (`lib/format.ts`)

| Helper | Local copies | Note |
|---|---|---|
| `fmtDate` | `admin-panel.tsx:635,789` (+`formatDate:559`), `all-meetings:12`, `all-requests:19`, `crm-requests:18`, `crm-workspace:56`, `deals:23`, `employee-profile:49`, `hr-workspace:187`, `leads:46` | Formats differ: `en-GB` "5 Dec 2026" vs `en` "Dec 5, 2026". Pick one per context (short / with year) |
| `fmtTime` | `admin-panel:640`, `all-meetings:271`, `all-requests:23`, `chat:113`, `crm-history:30`, `crm-requests:24`, `home-dashboard:47` (frozen, leave as is) | Add `fmtTime(iso)` alongside the existing `timeLabel(HH:MM)` |
| `friendlyDate` | `crm-history:20`, `crm-performance:67`, `crm-tasks:39` | Already exported. Delete the local copies |
| `todayISO` / today | `ui/date-picker.tsx:9`, `attendance:50,366`, `finance:489`, `admin:1707`, `leads:43,890,942`, `outside-meeting-form:46`, `crm-workspace:54` + H-4 sites | Use `todayISO()`. Add `addDaysISO(n)` for `tomorrowDate` and hr-requests |
| `daysInMonth` | `attendance:667`, `crm-workspace:878`, `finance:38,105`, `date-picker:91`, `work-schedule:303` | Already exported |
| `uid` | `leads-workspace:44` (unused), `crm-store:176`, plus about 20 inline `Date.now()+Math.random()` ids | New `lib/ids.ts`: `uid(prefix)` for ids, `secureToken(prefix)` for tokens (C-6) |
| `initials` | `leads:446`, `admin:1768`, `crm-tasks:1799,1872`, `ui/avatar.tsx` (first + last initial, unlike `nameInitials`) | `nameInitials` + `avatarBg` |
| `relTime` / `timeAgo` / `fmtDateTime` | `notifications.ts:24`, `tracking/[id]:27`, `leads:53` | Add `relTime` to `format.ts` |

---

## 6. Large-file split plans

Each split is a move with no behaviour change, done one extracted file per commit. New folders: `components/<domain>/…`.

| File (lines) | Proposed split |
|---|---|
| `leads-workspace.tsx` (3,180) | `leads/lead-list.tsx` (table, filters, toolbar), `leads/lead-dashboard.tsx` (stats), `leads/lead-detail.tsx` (L1021–1709, ~700 lines, which splits further into timeline, actions and notes), `leads/modals/{lead-form, csv-import, assign, bulk-assign, add-action, log-request, log-meeting}.tsx`, `leads/ask-responses-panel.tsx`, `leads/use-leads-identity.ts` (replaces the `deriveLeadsIdentity` and `IdentityGate` code). Shell under 300 lines |
| `job-applications-workspace.tsx` (2,710) | `recruitment/{applications-tab, links-tab, application-detail, detail-header}.tsx`, `recruitment/tabs/{profile, interviews, exams, comms}.tsx`, `recruitment/modals/{schedule-interview, schedule-exam, decision, onboard-employee}.tsx`. Promote `ConfirmDialog`, `OverflowMenu`, `Lightbox` and `SectionCard` to `components/ui/` |
| `admin-panel.tsx` (2,640) | One file per tab: `admin/{zones, locks, permissions, users, departments, projects, audit}-tab.tsx`, plus the HR-shared `hr/{holidays, office-schedule, hr-profiles}-tab.tsx`, which are exported to `hr-workspace` today. Delete `MeetingsTab` |
| `crm-performance-workspace.tsx` (2,070) | `performance/{day-card, month-view, all-month-view, all-day-view, extra-tasks, adjustments-panel, competition, sales-targets}.tsx`, `performance/modals/{assign-task, adjustment}.tsx` |
| `crm-tasks-workspace.tsx` (1,994) | `tasks/forms/{ads, knowledge, calls, rotation, request, meeting}.tsx`, `tasks/custom/{ack-modal, priority-assessment, resources, voice-recorder}.tsx`, `tasks/task-list.tsx` |
| `crm-workspace.tsx` (1,202) | **Delete** (M-1) |
| `app-shell.tsx` (1,120) | `shell/{sidebar, topbar, user-switcher, notification-dropdown, lead-ask-banner, assign-modal}.tsx`, `chat/floating-chat.tsx` (L685–1112). `shell/nav-config.ts` holds `ROUTE_ACCESS` (C-1) |
| `employee-profile.tsx` (1,044) | `profile/{header, details, documents, equipment, id-preview}.tsx`, and `lib/equipment-store.ts` (M-6) |
| `home-dashboard.tsx` (1,215) | **Frozen.** Only token and font inheritance |

---

## 7. Systemic patterns

1. **Each workspace has its own design system.** Modals, tabs, badges, stats and fields are re-implemented in each file. That is the root cause of M-9, H-9 and H-10, and the fix is primitives, then migration.
2. **Access is decided by role literals in three places**: the nav arrays, `FULL_ACCESS_ROLES` copies (app-shell, notifications, leads-store) and the permissions matrix. They disagree. Consolidate into one `lib/access.ts`.
3. **The muted-text token fails contrast**, and both CLAUDE.md and the impeccable agent prescribe it.
4. **UTC dates are used where local dates are meant.** This is a time bomb for an Egyptian team that works late.
5. **Prototype honesty slips.** Some copy claims nothing is saved, or claims something was sent. Public links silently fail on other devices.

**What's working (keep it):** store modules with `on…Changed` events; commission math kept pure in `deals-store`; sound password hashing and session TTL; the `/hr` tab architecture; the `TabBar` in `hr-workspace`/`approvals` (a good base primitive); `job-applications` has the best ARIA coverage (18 attributes); the global `*:focus-visible` outline; dark mode applied fairly consistently (3,954 `dark:` classes).

---

## 8. UX audit by page

Each dimension is scored 1–5: **H**ierarchy, **D**ensity, **C**onsistency, **S**tates (empty/loading/error), **M**obile, **R**TL/Arabic readiness, **A**ccessibility. Scores come from reading the code (see "How this was produced" at the top), so check them on screen.

| Page | H | D | C | S | M | R | A | Top 3 problems → fix |
|---|---|---|---|---|---|---|---|---|
| **Home** `/` _(frozen)_ | 4 | 3 | 3 | 3 | 3 | 2 | 2 | Global fixes only: (1) 33 uses of 10–11 px text; (2) `text-white/35–50` meta on dark cards fails contrast; (3) 3 clickable divs. Flagged for your decision, not for change |
| **Leads** `/leads` | 3 | 2 | 2 | 3 | 2 | 1 | 1 | (1) 20 clickable rows/divs and 0 ARIA, so the main list is unreachable by keyboard → rows with real link/button actions; (2) 55 tiny-text uses, and status, source, stars and next-action all compete in each row → define a column hierarchy (client · status · next action · owner) and put the rest in detail; (3) 12 bespoke modals with different footers → `<Dialog>` + `<ConfirmDialog>`. Also: `IdentityGate` flash, Arabic client names without `dir="auto"` |
| **Daily Tasks** `/crm/tasks` | 3 | 3 | 2 | 3 | 3 | 3 | 2 | (1) 19-field Knowledge form in a modal → full-page or sheet form with sections and a sticky submit; (2) labels not linked to inputs → `<Field>`; (3) the custom `Modal` (L57) has no focus trap. Arabic labels already exist: add `dir="auto"` to textareas |
| **Client Requests** `/crm/requests` | 3 | 3 | 3 | 3 | 3 | 2 | 2 | (1) Local `fmtDate`/`fmtTime`; (2) form labels not linked; (3) the empty state has no next step |
| **Meetings** `/meetings` | 3 | 3 | 3 | 4 | 3 | 2 | 3 | (1) UTC `min` date (`:351`); (2) StatusBadge is local, with its own colours; (3) the outside-meeting time picker is a custom control that needs keyboard support |
| **My Tasks History** `/crm/history` | 3 | 3 | 2 | 3 | 2 | 2 | 2 | (1) Violet "calls" chip is off-brand; (2) local `friendlyDate`/`fmtTime`; (3) only 1 breakpoint class, so mobile is unverified |
| **Team Performance** `/crm/performance` | 2 | 2 | 2 | 3 | 2 | 2 | 2 | (1) Day, month, all, targets and competition sit on one screen, so it's dense → tabs: Today · Month · Targets · Competition; (2) 27 tiny-text uses and colour-only dots for task status (purple) → icon + label legend; (3) the static `SALES_EMPLOYEES` misses new hires (H-5) |
| **Client Lifecycle** `/client-lifecycle` | 3 | 3 | 2 | 3 | 3 | 2 | 2 | (1) Tabs duplicate 4 standalone routes → make it the single home (see IA); (2) yet another inline tab style; (3) the `h1` style differs from other pages |
| **Deals** `/deals` | 3 | 3 | 2 | 3 | 3 | 2 | 2 | (1) No visibility filtering and no route guard (C-1, pending #4); (2) one-click Delete in solid rose → confirm + overflow menu; (3) creator hard-coded (C-4). Violet Supervisor chip |
| **Sales Target** `/sales-target` | 3 | 4 | 3 | 3 | 3 | 2 | 3 | (1) Unguarded route; (2) static employee list; (3) progress bars need a numeric `aria-valuenow` |
| **Approvals** `/approvals` | 4 | 3 | 3 | 3 | 2 | 2 | 2 | (1) Only 1 breakpoint class: approve/decline cards on mobile need a thumb-reachable action row; (2) eye-icon-only detail button needs an `aria-label`; (3) 10 tiny-text uses |
| **HR & Attendance** `/requests/excuse` | 2 | 3 | 2 | 3 | 3 | 2 | 2 | (1) The URL and label don't match ("excuse" hosts attendance, leave, letters and history); (2) two `<h1>` (page + embedded AttendanceWorkspace); (3) tab descriptions repeat what the forms say → split into My Attendance and My Requests (IA) |
| **Attendance** `/attendance` | 4 | 3 | 3 | 3 | 3 | 2 | 2 | (1) UTC date in the excuse shortcut (`:571`); (2) the late popup uses an indigo accent; (3) geolocation states are good, but errors use colour only |
| **Office Supplies** `/office-supplies` | 3 | 3 | 3 | 2 | 2 | 2 | 2 | (1) Native `confirm()` on delete; (2) 0 breakpoint classes, so the table relies on horizontal scroll; (3) no empty state for the filtered tabs |
| **My Profile** `/profile` | 3 | 2 | 2 | 3 | 3 | 2 | 1 | (1) 8 clickable divs, 0 ARIA, 21 tiny-text uses; (2) `alert()` when the phone is missing → inline hint next to the WA button; (3) equipment saved through direct localStorage (M-6) |
| **Chat** `/chat` | 3 | 3 | 3 | 3 | 3 | 2 | 1 | (1) 6 clickable divs for the conversation list, 0 ARIA; (2) Arabic messages need `dir="auto"` per bubble; (3) the floating chat duplicates this page's logic inside app-shell |
| **HR Management** `/hr` | 4 | 3 | 3 | 3 | 2 | 2 | 2 | (1) 6 tabs with icons don't fit on mobile → scrollable tab strip or a select; (2) 0 breakpoint classes in `hr-workspace`; (3) Approvals table rows need labelled actions. The Recruitment sub-area is reviewed separately below |
| **Recruitment** `/hr?tab=recruitment` | 3 | 2 | 3 | 3 | 3 | 2 | 3 | (1) 44 tiny-text uses (the densest screen); (2) 10 purple/violet uses in status colours; (3) WA links that only work on this device (H-7) |
| **Finance** `/finance` | 3 | 3 | 3 | 3 | 3 | 2 | 2 | (1) The calendar day-cell click target may be too small on mobile; (2) the CSV export button label is unclear; (3) local `daysInMonth` ×2 |
| **Admin** `/admin` | 3 | 2 | 2 | 3 | 1 | 2 | 1 | (1) 7 tabs plus `rounded-3xl` cards, a different look from HR; (2) 5 breakpoint classes in 2,640 lines, so mostly desktop-only; (3) `confirm`/`alert`, and a fake "reset link sent" |
| **CRM Tasks settings** `/crm/settings` | 3 | 3 | 3 | 2 | 3 | 3 | 2 | (1) Belongs in Admin, not as its own nav item; (2) the `SectionCard` is a duplicate primitive; (3) saving gives no visible confirmation |
| **Announcements** `/announcements` | 3 | 4 | 3 | 3 | 3 | 2 | 2 | (1) Same component as HR › Announcements, but the role difference is unclear; (2) labels not linked; (3) post body needs `dir="auto"` |
| **Notifications** `/notifications` | 3 | 4 | 3 | 3 | 4 | 2 | 2 | (1) Items aren't links even when an `href` exists; (2) read-state logic duplicates the bell's; (3) the `Badge` "danger" tone for unread count is alarming → neutral count |
| **Login / Change / Forgot password / Welcome** | 4 | 4 | 3 | 4 | 4 | 2 | 3 | (1) Forgot-password shows a reset link to anyone and reveals which accounts exist (C-7); (2) 9 uses of 10–11 px text on the welcome page; (3) good password-strength UX, keep it |
| **Apply / Status / Exam** (public) | 3 | 3 | 2 | 3 | 3 | 2 | 2 | (1) Only work on the creator's device (H-7); (2) the status page uses blue and violet steps (off-brand); (3) the exam `border-l-4` side-tab |
| **Tracking** `/tracking/[id]` | 3 | 3 | 3 | 3 | 4 | 2 | 2 | (1) Leaflet typed through `any`; (2) "stale" is shown only through colour; (3) a live GPS relay exists although CLAUDE.md defers GPS tracking (policy drift, document it) |
| **Legacy** `/employees` `/bookings` `/field-agents` `/settings` `/meetings/[id]` `/crm` | — | — | 1 | — | — | — | — | Remove or redirect (§4) |

---

## 9. Proposed sidebar IA

The goal: one place per job. Navigation is grouped by **who is doing the work**. Requests and approvals are each split by domain (personal vs team), and no route duplicates another.

```
Home                                   (frozen)
Inbox ─ Notifications · Chats

MY WORK                     everyone
  Attendance                /attendance        (today, month, check-in/out)
  My Requests               /requests          (leave · excuse · HR letter · history)
  Office Supplies           /office-supplies
  My Profile                /profile

SALES                       Broker, Marketeer, Sales Mgr, CEO
  Daily Tasks               /crm/tasks         (+ "History" tab ← /crm/history)
  Leads                     /leads
  Client Requests           /crm/requests
  Meetings                  /meetings
  My Deals & Targets        /deals             (role-filtered: own deals + own target)

SALES MANAGEMENT            Sales Mgr, CEO
  Team Performance          /crm/performance
  Team Pipeline             /client-lifecycle  (Requests · Meetings · Deals · Targets)
  Meeting Approvals         /approvals

PEOPLE & OPERATIONS         Ops Admin, CEO (+ Finance for Finance)
  HR                        /hr                (Employees · Recruitment · Approvals · Holidays & Schedule · Announcements)
  Finance                   /finance           (Finance, CEO)
  Settings                  /admin             (Zones · Locks · Roles · Users · Departments · Projects · CRM Task Rules ← /crm/settings · Audit)
```

Redirects (all keep query params; every Home link keeps working):
`/requests/excuse?tab=attendance` → `/attendance`; `/requests/excuse?tab=excuse|vacation|letter` → `/requests?tab=…`; `/management/requests|meetings` → `/client-lifecycle?tab=…`; `/sales-target` → `/deals?tab=targets`; `/crm/history` → `/crm/tasks?tab=history`; `/crm/settings` → `/admin?tab=crm-tasks`; `/crm` → `/crm/tasks`; legacy page-kit routes as in §4.

Changes from today: rename "HR & Attendance" into two clear items; drop the "Marketing" group (it held one item, Leads, which belongs with Sales); "Client Lifecycle" becomes "Team Pipeline"; "CRM Tasks" settings moves into Settings; give Brokers a filtered Deals view (needs a decision).

---

## 10. Proposed phase plan

Every phase ends with typecheck, lint and build passing, plus a summary, and then I stop for your OK. Changes stay small, at most one extracted component or one concern per commit.

| Phase | Content | Needs approval for | Home impact |
|---|---|---|---|
| **1 — Safety & correctness** | C-1 (`ROUTE_ACCESS` guard), C-2, C-3, C-4, C-5, C-6, C-7, H-1 (wire or hide keys), H-2 (viewport), H-4 (UTC dates), H-5, H-6/H-7 (honest copy), H-8 (deal delete confirm), M-14, M-15. Update CLAUDE.md drift (L-5) | 🔒 every item except H-2/H-6/H-7 copy | None (viewport has no visual change at 100 %) |
| **2 — Dead code & helpers** | Delete `crm-workspace`, page-kit legacy exports, `MeetingsTab`, `IdentityGate`, unused imports; route redirects from §4; `lib/format.ts` + `lib/ids.ts` consolidation (M-8); store extraction (M-6, M-7); identity `ready` flag (M-4) | Whether unified date formats may change output | None |
| **3 — Design foundation** | `DESIGN.md` (impeccable `document`), CSS-variable tokens and Tailwind theme mapped 1:1 to current hex (M-11); primitives in `components/ui/`: `Dialog`, `ConfirmDialog`, `Tabs`, `Field`/`Input`/`Select`/`Textarea`, `Table`, `StatusBadge`, `StatTile`, `EmptyState`, `PageHeader`, `Toast`; brand-safe categorical palette (M-10) | Radix Dialog/Tabs/Select/Popover/Toast; font choice (M-12); muted-text contrast fix (H-3) | Font and contrast tokens **would** change Home, so I'll ask |
| **4 — IA & shell** | New sidebar (§9), redirects, consistent `PageHeader`, split `app-shell` (§6), mobile nav | Final IA | Sidebar only (outside Home's file) |
| **5 — Sales surfaces** | Leads (split + migrate), Daily Tasks, Client Requests, Meetings, Deals & Targets (role-filtered), Team Pipeline, Team Performance, Approvals | Deals visibility rule | None |
| **6 — People & Ops surfaces** | HR + Recruitment (split), Admin (split), Finance, Attendance & My Requests, Office Supplies, Profile, Chat, Announcements, Notifications | — | None |
| **7 — Public & auth pages** | Login, welcome, change/forgot password, apply, status, exam, tracking | Forgot-password enumeration copy | None |
| **8 — Hardening** | RTL (`dir="auto"` everywhere, logical properties), a11y pass (focus, labels, keyboard rows, reduced motion), impeccable `audit` re-run, unit tests for `lib/*` | Adding Vitest (dev dependency) | None |

---

### Backlog — Phase 5 (Sales surfaces)

- **Broker "Submit deal" form** (decision after Phase 1). Brokers cannot create deals directly (only CEO / Owner, Sales Manager and Finance can). Add a "Submit deal" form for Brokers with client, project, unit, price, reservation date and notes, and **no commission fields**. It creates a deal with status **"Pending approval"**. A Sales Manager then completes the commission split and approves it. Needs a new `DealStatus` value, so it is a store-shape change to approve when Phase 5 starts.

## 11. Decisions I need from you

1. **Phase 1 logic fixes (🔒):** approve all of them, or name the ones to exclude.
2. **Deals visibility:** should Brokers see their own deals (as a party) and only their own commission line? Should Marketeers see deals from their own leads? Should Finance see everything?
3. **Lead access for Finance / Operations Admin:** keep full access to client phone numbers, or limit them to read-only aggregates?
4. **Global visual changes that touch Home:** (a) muted text slate-400 → slate-500 for contrast; (b) a font pair with Arabic support through `next/font`. Approve or reject each.
5. **Radix primitives:** OK to add `@radix-ui/react-dialog`, `-tabs`, `-select`, `-popover`, `-toast`?
6. **Unused permission keys (H-1):** wire them in, or hide them until the backend phase?
7. **IA (§9):** approve it, or say what to change.
8. **Vitest** for `lib/*` unit tests: yes or no.
