# OpsHub — Project Memory

## Purpose and current scope

OpsHub is a self-hosted internal operations platform. The current implementation is a **UI-first HR, attendance, and CRM prototype** using synthetic, browser-local data only.

The present user-facing scope is:

- Employee attendance check-in and check-out with deduction tracking
- Admin-configured company location label and allowed check-in radius
- Employee-private attendance view: personal status, shift, records, deductions
- Employee-private meeting agenda: users see only their own meetings
- CRM daily tasks: Ads, Projects in Market (Knowledge), Calls, Rotation
- CRM requests and meetings (unified card, per-employee targets)
- CRM performance tracking and task history
- Finance dashboard: tabbed view — Employees Attendance (per-employee stats, calendar, all-employees table) and Office Supplies Expenses (period cost tiles, recent fulfilled)
- Settings (`/admin`): Users, Roles, Departments, Audit Trail, Zones, Locks, Projects in Market, CRM Task Rules (HR/schedule/holidays/announcements live in HR Management)
- Admin-assigned extra tasks appear as numbered task cards in employee CRM daily tasks
- Manager deduction & bonus system (`CRMAdjustment`) with per-employee notes
- Bonuses and deductions reflected in attendance calendar, finance dashboard, and CRM daily tasks
- **Leads CRM**: unified pipeline — capture, assignment, action tracking, duplicate detection, CSV import/export, role-based visibility
- **Lead Ask system**: manager sends a readiness popup to sales agents; agents respond Ready/Not Ready; manager sees responses and assigns leads inline without leaving the current page
- **Deals**: post-Won deal records with flexible multi-party commission splits and company net calculation
- **Sales Targets**: per-salesperson monthly/quarterly/yearly progress against EGP targets
- **Identity switcher**: demo-only user switcher (`NEXT_PUBLIC_DEMO_MODE=true`, CEO / Owner session only) that changes the active employee across all workspaces
- **Role-based permissions**: per-role permission matrix stored in `localStorage`, admin-editable
- **Competition leaderboard**: admin-controlled metric cards on Home page, per-metric expiry (7d/14d/30d/always)
- **Notifications**: dynamic in-app notifications derived from live localStorage state
- **Live location relay**: server-side GPS relay for outside meetings (`app/api/meetings/[id]/location`)
- **Office Supplies**: table-based request management with dropdown status selector, inline cost input for "Done", role-based permissions (`supplies_view_all`, `supplies_manage`, `supplies_view_cost`)
- **HR page** (`/hr`): tabbed workspace — Employees, Recruitment, Approvals (one review queue for leave/excuse/letter), Office & Schedule, Holidays, Announcements
- **My Requests** (`/requests`): leave, excuse and HR-letter forms plus the person's request history (old `/requests/excuse` redirects)
- **Meeting Approvals page** (`/approvals`): dedicated sidebar page for outside meeting approvals only (no leave/excuse/letter — those are in HR Management > Approvals)
- **Recruitment** (`/hr?tab=recruitment`, `components/job-applications-workspace.tsx`): full end-to-end hiring pipeline — application links, online form, CV shortlist scoring, exam with proctoring, multi-round interviews, accept/reject with WA notifications, onboarding to employee

## Workspace and access model

The application is organised into two primary workspaces:

- **Workplace:** attendance, office operations, leave, deductions, payslips, and HR workflows.
- **CRM:** daily tasks, requests, meetings, performance, history, and field-sales workflows.

Sales users can access their own Workplace/HR information and the CRM in separate top-level tabs. Employees see only personal Workplace data; HR/admin roles manage broader people and payroll data; CRM visibility is role-based.

## Brand commitment

Use `public/Logo.png` as the brand asset. The visual system is formal and modern, informed by the logo's deep evergreen/teal and near-black palette. Avoid the previous purple SaaS visual language.

Product name constant: `PRODUCT_NAME` from `lib/brand.ts` → `"B Investment OpsHub"`.

Browser icons are Next.js file conventions generated from the "B" mark in `public/Logo.png`: `app/favicon.ico` (32 px), `app/icon.png` (512 px, transparent corners, white letter) and `app/apple-icon.png` (180 px, opaque white tile). Without `favicon.ico` every page logged a console 404 for the browser's automatic `/favicon.ico` request.

## Design tokens (`app/globals.css`, `tailwind.config.ts`)

All colors, radii, shadows, and motion durations are defined as CSS custom properties and mapped to Tailwind utilities. **Never use hardcoded hex values** — use the token classes instead.

### Brand scale (teal)
`brand-25` through `brand-950` — 12-step scale from near-white to near-black. Primary interactive: `brand-700`. Hover: `brand-800`. Link text: `brand-700` (hover `brand-600`). `brand-500` and below are non-text accents only (fail AA for text on white).

### Semantic colors
- **Success**: green (`success-50/500/700`) — not teal
- **Warning**: amber (`warning-50/500/700`)
- **Danger**: rose (`danger-50/500/700`)
- **Info**: blue (`info-50/500/700`) — not sky or teal

### Surfaces & text
`surface-page`, `surface-card`, `surface-raised` — light and dark mode. `text-primary`, `text-secondary`, `text-muted` (#5B6B80, AA-compliant on all brand surfaces), `text-on-brand`, `text-link`, `text-link-hover`.

### Other tokens
- Borders: `border-default`, `border-subtle`, `border-focus` (brand-600)
- Form controls: `control-off` (slate-500 light / slate-400 dark), `control-on` (brand-700 / brand-500), `control-mark` (white / brand-950) — used by `Checkbox` and `Switch` only
- Radius: `radius-sm` (4px), `radius-md` (6px), `radius-lg` (10px), `radius-xl` (14px)
- Shadows: `shadow-sm`, `shadow-md`, `shadow-lg`
- Motion: `duration-fast` (120ms), `duration-normal` (200ms), `duration-slow` (350ms) — `prefers-reduced-motion` zeroes all

### Focus ring
Every interactive element: `focus-visible:ring-2 ring-brand-600 ring-offset-2`. Verified ≥ 3:1 contrast.

### Dark mode
Single card surface (neutral-900 with brand accents). Override variables in `.dark` block of `globals.css`.

### Contrast guarantees (`lib/contrast.test.ts`)
26 tests verify WCAG AA compliance: text-primary/secondary/muted on white/brand-25/brand-50 (light) and slate-800/brand-950 (dark); brand-700 on light surfaces ≥ 4.5:1; white on brand-700 ≥ 4.5:1; focus ring ≥ 3:1; semantic pill text (700 on 50) ≥ 4.5:1. Checkbox / Switch: unchecked border, off outline + thumb, checked fill and check mark ≥ 3:1 in light and dark (`--control-off/on/mark`, Tailwind `control-off/on/mark`).

## Language and text direction (Phase 8)

- **The UI is English only**: no translations, no language switch, no RTL layouts (decision 2026-12-14). **No Arabic text in the app (2026-12-15)**, with one exception: the CRM custom-task voice recorder (`components/crm/tasks/voice-recorder.tsx`) keeps its Arabic instructions and buttons when the voice language is Arabic. Removed: Arabic leave-type, document and custom-task labels (`labelAr` / `nameAr` are optional legacy fields, never shown or written), the Arabic label column in Settings › CRM Task Rules, the Arabic WhatsApp welcome / reset messages, the Arabic office address default. Arabic detection uses `\u0600-\u06FF` escapes; Arabic samples remain only in tests and the screenshot script (they check typed Arabic).
- **Typed Arabic still displays correctly** (A6, `lib/text-direction.ts`, tested): `Textarea` always and `Input` for free-text types (`autoDirType`: text / search) carry `dir="auto"`; emails, phones, numbers and passwords stay LTR. Prose that people typed (notes, reasons, feedback, messages, announcement bodies, every `whitespace-pre-*` block) is `dir="auto"` + `text-start`. Single-line names and labels stay in the UI's alignment: `<bdi>{name}</bdi>`, or `dir="auto"` + `text-left` on truncated spans (chat list, thread header). New screens follow the same rule; the frozen Home dashboard is untouched.

## Typography

- **Inter** (Latin): `var(--font-inter)`, loaded via `next/font/google` in `app/layout.tsx`.
- **IBM Plex Sans Arabic** (Arabic): `var(--font-plex-arabic)`, weights 400/500/600/700.
- Tailwind `fontFamily.sans` resolves to Inter → Plex Arabic → system fallbacks.
- Money and tabular data: `font-variant-numeric: tabular-nums` (Tailwind: `tabular-nums`).
- Mobile inputs: ≥ 16px to prevent iOS zoom.

## UI primitives (`components/ui/`)

Radix-based primitive library. Import these instead of building ad-hoc UI.

| Component | File | Radix? | Purpose |
|---|---|---|---|
| `Button` | `button.tsx` | Slot | Primary action, 6 variants (default/secondary/outline/ghost/destructive/link) |
| `Badge` | `badge.tsx` | — | Inline label, 6 tones (default/success/warning/danger/info/brand) |
| `StatusPill` | `status-pill.tsx` | — | Auto-mapped status → tone badge (all app statuses covered) |
| `Input` | `input.tsx` | — | Text input with token styling |
| `Textarea` | `textarea.tsx` | — | Multiline input |
| `FormField` | `form-field.tsx` | Label | Label + input + error wrapper |
| `Select` | `select.tsx` | Select | Full Radix Select with trigger/content/item |
| `Checkbox` | `checkbox.tsx` | Checkbox | Accessible checkbox |
| `Switch` | `switch.tsx` | Switch | Toggle switch |
| `Dialog` | `dialog.tsx` | Dialog | Modal dialog with overlay; Esc / Close give focus back to whatever opened it (menu items resolve to their menu trigger; `return-focus.ts`, rule tested in `lib/return-focus.ts`) — also `Sheet` |
| `Sheet` | `sheet.tsx` | Dialog | Side panel (top/right/bottom/left) |
| `ConfirmDialog` | `confirm-dialog.tsx` | Dialog | Destructive action confirmation |
| `Tabs` | `tabs.tsx` | Tabs | Tabbed navigation |
| `Tooltip` | `tooltip.tsx` | Tooltip | Hover tooltip |
| `DropdownMenu` | `dropdown-menu.tsx` | DropdownMenu | Context/action menu |
| `Combobox` | `combobox.tsx` | Popover | Searchable select |
| `Toast` | `toast.tsx` | Toast | Notification toast with provider |
| `Table` | `table.tsx` | — | Styled table with sticky header |
| `StatTile` | `stat-tile.tsx` | — | Metric card (value + label + optional delta) |
| `PageHeader` | `page-header.tsx` | — | Page title + subtitle + actions |
| `Section` | `section.tsx` | — | Content section with heading |
| `EmptyState` | `empty-state.tsx` | — | Empty data placeholder |
| `Skeleton` | `skeleton.tsx` | — | Loading placeholder |
| `Pagination` | `pagination.tsx` | — | Page navigation |
| `Timeline` | `timeline.tsx` | — | Vertical event timeline |
| `Toolbar` | `toolbar.tsx` | — | Toolbar with search + filter slots |
| `SortableHead` | `sortable-head.tsx` | — | Table header cell that sorts (`aria-sort`); used by Employees, HR Approvals, My requests history |
| `DatePicker` | `date-picker.tsx` | Popover | `YYYY-MM-DD` value, shown as "11 Dec 2026" (never numeric) + calendar: arrows / Home / End / PageUp / PageDown (Shift = year), Enter picks, Esc closes (only the calendar) and returns focus; `min` / `max`; grid logic in `lib/date-grid.ts` (tested) |

### Category palette (`lib/category-palette.ts`)
Eight muted, non-purple hues (`teal blue cyan green amber orange rose slate`) for telling neighbouring **categories** apart: `CATEGORY_PILL` (700 on 50 / 300 on 950, AA-tested in `lib/category-palette.test.ts`), `CATEGORY_DOT`, `CATEGORY_ICON`, and `rolePillClass(role)` for employee role chips. Statuses use `<StatusPill />` (semantic tones, plus `cyan`/`orange` where a pipeline needs more stages; `hue=` takes any category hue and wins over `tone`, used by Recruitment's `STATUS_HUE`). Neighbours never share a hue; colour is never the only signal. Tailwind scans `lib/**` too, because these class strings live there. Semantic colours (`success-500` …) are `var()` hex values, so opacity modifiers such as `border-warning-500/30` generate nothing: use a palette shade instead.

### Dev showcase
`/dev/ui` — renders every primitive in light and dark mode. **Production-blocked** (`redirect("/")` when `NODE_ENV === "production"`).

## App shell (`components/app-shell.tsx`, `components/shell/`, `docs/SHELL.md`)

- `app-shell.tsx` only composes: `Sidebar` (+ `SidebarGroup`, `NavItem`, `UserMenu`), `Topbar` (+ `ChatLauncher`, `NotificationBell`), `CommandPalette`, `MobileSidebarSheet` / `MobileBottomNav`, `FloatingDock` (`FloatingChat` panel under the top bar, `LeadAskBanner` bottom right). No chat button floats over page content (Phase 6c).
- Sidebar IA lives in `lib/nav-config.ts` (Home · My Work · Sales · Sales Management · People & Operations). Visibility comes **only** from `canAccessRoute()`; never add role lists to the shell. Badges: `lib/nav-badges.ts`.
- Collapsed sidebar is remembered per user (`lib/shell-prefs.ts`, key `opshub_sidebar_collapsed:<employeeId>`). Theme toggle is not persisted (unchanged behaviour).
- Command palette (Ctrl/Cmd+K): `lib/command-palette.ts`, filtered by route access and `filterVisibleLeads`. Deep links: `/leads?lead=<id>` (respects the broker urgent-lead block), `/profile?employeeId=<id>`, `/hr?tab=recruitment&application=<id>`.
- Brokers get a bottom nav below 768 px. One content container (`max-w-[1440px]`, `px-4 sm:px-6 lg:px-8`); pages start with `<PageHeader>` and no `eyebrow` (see `docs/SHELL.md`).
- Screenshots: `node --no-warnings scripts/screenshots.mjs` against a running build (`BASE=http://localhost:3100`); needs `npm install --no-save playwright` and Google Chrome. Output in `docs/screenshots/phase-4/`.

## Technology

- Next.js App Router, React, TypeScript, Tailwind CSS, shadcn-style components
- NestJS API scaffold (`GET /health`) — no frontend API integration yet
- Docker Compose with web, API, PostGIS, and Redis declarations
- Local Docker UI runtime available on `http://localhost:3000` using container `opshub-web-local`

## Shared utilities — always import, never re-implement

### `lib/format.ts`
All date and display helpers. Import from here; do **not** redefine these inline in components.

| Export | Signature | Purpose |
|---|---|---|
| `localDateISO` | `(d?) → string` | Local calendar date of `d` as `YYYY-MM-DD` |
| `todayISO` | `() → string` | Today (local) as `YYYY-MM-DD` |
| `parseLocalDate` | `(iso) → Date` | `YYYY-MM-DD` at local midnight (not UTC) |
| `addDaysISO` / `addMonthsISO` | `(n, from?) → string` | Local date arithmetic, default from today |
| `isoDate` | `(year, month, day) → string` | Build a date string (month is 0-indexed) |
| `daysInMonth` | `(year, month) → number` | Days in a calendar month |
| `friendlyDate` | `(iso) → string` | "Today" / "Tomorrow" / "Yesterday" / short locale date |
| `timeLabel` | `(HH:MM) → string` | 24-h `HH:MM` → `H:MM AM/PM` |
| `fmtEGP` | `(n) → string` | Compact: "1.5M EGP" / "250K EGP" |
| `fmtEGPFull` | `(n) → string` | Full with locale commas: "1,500,000 EGP" |
| `nameInitials` | `(name) → string` | First letter of each word, up to 2, uppercase |
| `avatarBg` | `(name) → string` | Deterministic Tailwind bg/text classes for avatar |
| `toWhatsAppNumber` | `(phone) → string \| null` | Digits for wa.me / api.whatsapp.com; Egyptian local numbers get `20` |
| `maskPhone` | `(phone) → string` | `0115•••••076` (first 4 + last 3, fixed width) |
| `fmtDatePadded` | `(YYYY-MM-DD) → string` | "05 Dec 2026" |
| `fmtDateGB` | `(date or ISO, empty = "—") → string` | "5 Dec 2026"; `empty` when there is no value |
| `fmtWeekdayDateYear` | `(YYYY-MM-DD) → string` | "Sat, Dec 5, 2026" (unparsable input returned as is) |
| `fmtWeekdayDate` | `(YYYY-MM-DD) → string` | "Sat, Dec 5" |
| `fmtLongDate` | `(YYYY-MM-DD) → string` | "Saturday, December 5, 2026" |
| `fmtTime` | `(ISO) → string` | "09:30 AM" |
| `fmtTimeShort` | `(ISO) → string` | "9:30 AM" |
| `relTime` | `(ISO?, now?) → string` | Notifications: "now" / "5m ago" / "3h ago" / "2d ago" / "Dec 5" |
| `lastSeenAgo` | `(ISO?, now?) → string` | Admin Users: "Never" / "Just now" / "5m ago" … "12d ago" |
| `elapsedAgo` | `(ISO, now?) → string` | Live tracking: "just now" / "12s ago" / "3m 4s ago" / "1h 5m ago" |

Also `fmtDateRange(from, to?)` → "5 – 8 Dec 2026" / "28 Dec 2026 – 2 Jan 2027". **Displayed dates are never all-numeric** (03/04 is ambiguous): use one of these helpers; storage stays ISO (tested in `lib/format-display.test.ts`). The display formats are not interchangeable: use the one the screen already shows. Their output is locked by `lib/format-display.test.ts`; do not add another local `fmtDate`/`fmtTime`/`friendlyDate`/`initials`.

**Dates:** a calendar date is always the user's *local* date. Never use `toISOString().slice(0, 10)` — that is the UTC date and is "yesterday" after midnight in Cairo.

### Other shared helpers
- `lib/ids.ts` — `secureToken(prefix, length?)` (CSPRNG, rejection-sampled) for every link/exam/welcome token; `uid(prefix?)` for every record id. Visit and excuse ids in `lib/requests-store.ts` use `uid()`; ids that collided under the old `Date.now()` ids are repaired once per browser by `lib/request-id-migration.ts` (flag `opshub_request_ids_migrated_v1`, also repoints attendance `meetingId` stamps and notification read state; tested). Vacation, letter, announcement, department, chat-group, custom-document and zone ids also use `uid()` (Phase 6a); duplicates from the old `Date.now()` ids are repaired once per browser by `lib/store-id-migration.ts` (flag `opshub_store_ids_migrated_v1`, run from each store's load; a renamed chat group gets a copy of its thread; tested). Never use `Math.random()` for tokens or ids (the one exception is the job-application id, whose last 8 characters are the candidate's reference number).
- `lib/csv.ts` — `toCsv`, `csvCell` (formula-safe), `downloadCsv`.
- `lib/access.ts` — route rules and lead contact rules (see *Access control*).
- `lib/deals-access.ts` — deal visibility and commission redaction (see *Deals*).
- `components/no-access.tsx` — the "No access" page the app shell renders for a denied route.
- `components/prototype-link-note.tsx` — `<PrototypeLinkNote />`, shown next to every WhatsApp send of an apply/exam/welcome/reset link (links only open on the creating device until the backend phase).
- `components/ui/inline-confirm.tsx` — `<InlineConfirm />`, the temporary inline confirmation used instead of `window.confirm()` (Phase 3 replaces it with a Radix ConfirmDialog). Never call `alert` / `confirm` / `prompt`.
- `lib/notification-read-store.ts` — per-user read state of notifications (`loadReadIds`, `saveReadIds`, `onReadIdsChanged`), shared by the bell and `/notifications` (`components/notifications-workspace.tsx`).

### `components/ui/wa-icon.tsx`
`<WAIcon />` — single source for the WhatsApp SVG icon. Import instead of pasting inline SVG.

### `lib/attendance-store.ts`
Exports `loadMonthRecords(year, month)`, `readAttendanceRecord(dateStr?)`, `writeAttendanceRecord(record, dateStr?)`, `recordMeetingCheckOut(...)`. Both `attendance-workspace` and `finance-workspace` consume these — do not re-implement the per-day iteration.

## Important constraints

- Keep TypeScript strict and UI components small and reusable.
- Label any demo/mock action clearly. Do not imply persistence where there is none.
- Do not add server-side authentication, GPS/location tracking, external file storage, or production notifications until an approved backend phase. (A client-side prototype login exists — see *Authentication (prototype)*.)
- Browser location must always be consent-aware. It can be denied, unavailable, or stale; missing updates do not prove presence.
- Never hard-code credentials. Configure local Compose credentials through `.env`.
- **Never hard-code employee names or IDs inside components.** Always read from `useIdentity()`.
- **Always import from `lib/format.ts`** for dates and display helpers — never redefine `todayISO`, `fmtEGP`, etc. inline.
- **Always import `<WAIcon />`** from `components/ui/wa-icon.tsx` — never paste the WhatsApp SVG inline again.

## Prototype identity

- Active user is resolved at runtime via `useIdentity()` from `components/identity-context.tsx` — **never hard-code employee names or IDs inside components**.
- The identity comes from the signed-in session. Before hydration (and with no session) it is the empty `GUEST_IDENTITY`, which has no role and no access; route guards also wait for `useIdentityReady()`.
- All data stored in browser `localStorage`; no server persistence.

## Attendance behaviour (`components/attendance/`) — Phase 6d Step B

- `components/attendance-workspace.tsx` re-exports `components/attendance/attendance-workspace.tsx`. PageHeader "Attendance" (today's date in the description), Radix Tabs Today / Month synced with `?tab=today|month` (`parseAttendanceTab`, `withTab`; page wrapped in Suspense).
- Today: status pill (Not checked in / Checked in / Checked out) plus Day off / Holiday from the schedule (no "shift" on a day off; a check-in there is an extra day), full-width Check in / Check out on phones, field check-in choice when an approved meeting exists. Checkout gates (CRM tasks for Sales, open meetings) are unchanged and say what to do.
- Location is honest (`locationView()` in `lib/attendance-view.ts`, `useLocationPermission()` reads the Permissions API without asking): **asking** (not asked yet / reading now), **allowed** (permission granted, or a reading ≤ 2 min old with distance ± accuracy and its age), **stale** (older reading: "does not show where you are now"), **denied** ("blocked for this site"), **unavailable**. Read once per tap (`maximumAge: 0`), never tracked; a missing reading is never presence. Field stamps say "office location not checked" (`stampSource()`).
- Late / early: `LateExcusePopup` (Dialog, Esc, focus return) offers the three same-day choices of the Phase 6e rules (use excuse time for exactly the uncovered minutes, accept the deduction shown first, decide later). It loads the day itself, so the Today card ("Decide now") and the Month day sheet reopen it until the day ends. Today shows each late / early window with its state and deduction, plus manager deductions and bonuses with times. Demo reset asks first (ConfirmDialog).
- The month's figures come from one hook, `useOwnMonthPay` (`components/attendance/use-own-month-pay.ts`), used by Attendance › Month and My profile › Attendance so both show the same Deductions / Bonuses / Net (HR's view of another profile shows manager adjustments only and links to Finance).
- Month: month navigator (past months), `MonthSummary` StatTiles Deductions / Bonuses / Net, then Present (working days; off-day check-ins counted apart) / Late / Absent / Hours; `MonthCalendar` (every day a button with an aria-label, category palette hue + icon + word: present green, late amber, absent rose, holiday teal, day off slate, today blue; `−Xd` / `+Xd`); records Table ≥ 1024 px, cards below; day detail in `DaySheet` (stamps and their source, late / early with the reason, manager deductions / bonuses). Absences count only past working days (today is still open); a month with no check-in on this device shows "No record" and Absent "—" (own page and Finance alike). Excuse coverage, waiting excuses and same-day choices change the day's word and deduction live (Phase 6e). The calendar has one Tab stop with arrow keys / Home / End; reason edits in the day sheet are audit-logged (`late_reason_edited` / `early_reason_edited`, old → new). Focus moves to the status heading after a stamp and when the late dialog closes.
- Rules (tested in `lib/attendance-view.test.ts`): `delayMinutesFor`, `hoursWorked`, `workedLabel`, `dayStatus`, `monthStats`, `payrollTotals`, `adjustmentsOn`, `calendarDay` / `monthCalendar`, `workingDaysSoFar`, `attendanceCsvRows`, `recordFor` / `ownRecord` / `unattributedDays`, `summaryRow` / `sortSummary` / `summaryTotals`, `locationView`.
- A future admin attendance view needs server-side RBAC and may display team records, exceptions, corrections, and reports.

## Attendance, excuse and deduction rules (Phase 6e — approved 2026-12-12; single source of truth, ask before deviating)

Code: `lib/excuse-payroll.ts` (pure engine, tested in `excuse-payroll.test.ts`), `lib/payroll-store.ts` (month-end runs, payroll close; `payroll-store` tests in the same file), `lib/work-schedule.ts` (deduction table). Attendance and Finance always read the same functions (`dayPay` via `monthStats` / `calendarDay` / `summaryRow` with a `PayContext` of the person's excuses and month-end allocations).

1. **Allowance:** 4 excuse hours (240 min) per calendar month, reset on the 1st, no carry-over. Hours left = 240 − approved − pending excuses dated in that month − hours applied at month end. Withdrawn / declined return their time. The stored `usedHours` is ignored. Counted in **exact minutes**. "Accept deduction" never uses excuse time. No request may exceed the time left (refused with the reason). Excuses of **30 minutes or less are still approved automatically** (kept on purpose) and count as approved.
2. **Planned excuse** (My Requests): at least one day before the excuse day (no same-day, past or backdated; this replaced the 6d "this month only" rule and the draft "3 days back" idea), a working day, ≥ 15 minutes, a reason, checked against the excuse day's own month. HR approves.
3. **Same-day dialog** (`late-excuse-popup.tsx`) after a late check-in / early check-out with minutes no excuse covers: (a) use exactly those minutes of excuse time (balance before → after; disabled with the reason when short), (b) accept the deduction (the table's result shown first; `lateChoice` / `earlyChoice: "deduct"` on the day record; audit-logged), (c) decide later → "Needs a decision", nothing deducted, choosable from the Attendance day sheet **until the end of that day**, then the normal deduction applies. This is the only way to excuse unplanned lateness.
4. **Coverage:** an excuse cancels only the minutes where its From–To overlaps the late window (shift start → check-in) or early window (check-out → shift end); an excuse without times covers its hours from shift start (Morning) / up to shift end (Evening). Pending minutes are not deducted while HR decides; declined ones are (employee notified, time returns). Uncovered minutes go through the deduction table. Day words: Excused, Partly excused, Excuse pending, Needs a decision, Deducted, Excused at month end (`PAY_STATE_LABEL`, `dayWord`).
5. **Deduction table** (HR › Office & Schedule, `deductionRules` in `opshub-demo-work-schedule-v1`) is the only source: **15 min → ¼ day, 30 min → ½ day, more than 30 → 1 day** (rules at 15 / 30 / 31). A saved table that still equals the old 15/30/60 default was replaced once (flag `opshub_deduction_table_v2`); a hand-edited table is kept. `deductionLabel` shows exact fractions.
6. **Early leave** is deducted by the same table **from 2026-12-12 on** (`EARLY_LEAVE_DEDUCTED_FROM`); earlier early check-outs never are. A field check-out (outside meeting closed) is not early leave. Late and early on one day **add up (no cap)**.
7. **Month end** (Finance › Month end, `payroll_manage`): per person, unused time cancels late/early deductions by their uncovered minutes, oldest first (late before early), never more than is left; a partly covered day is re-run through the table (45 min late = 1 day; 15 min applied → 30 left = ½ day; 45 applied → nothing). Preview before Apply / Apply for all; Undo until close; employee notified; audit-logged (`month_end_applied` / `month_end_undone`). Key `opshub_month_end_v1`. HR (`hr_manage`) sees a read-only summary from HR › Approvals.
8. **Payroll close** (`payroll_close`, Finance + CEO): locks that month's excuses, excuse decisions and withdrawals, same-day choices, month-end apply/undo and manager deductions/bonuses (`addAdjustment` / `deleteAdjustment` refuse). Close flags missing salaries and waiting days. Reopen: `payroll_reopen` (CEO / Owner only), audit-logged. Key `opshub_payroll_close_v1`.
9. **Salaries:** HR (`hr_manage`) edits salary in the profile (audit-logged old → new, `salary_changed`); Finance (`salary_view`) sees them read-only in Finance › Salaries with "last changed" and CSV; "Not set by HR" when missing. Finance has no /hr and no profiles.
10. Emergency leave keeps its own rule (same day or up to 3 days back; it is leave, not excuse time).

## Meetings behaviour

- The employee Meetings screen is **My meetings** only; it must not reveal other employees' meetings or assignments.
- Managers see all meetings in Team Pipeline › Meetings (`/client-lifecycle?tab=meetings`), opening `DetailsDialog` with `readOnly` (no close flow; adds agent, check-in plan, Track live); meeting approvals live on `/approvals`.
- Code lives in `components/meetings/` (agenda, card, dialogs, approval card/actions, filter buttons, live-tracking hook); pure rules in `lib/meetings.ts` and form validation in `lib/meeting-form.ts` (both tested).
- Agenda: filter buttons Upcoming / Waiting / All (All adds status filters), meetings grouped by day under **Today**, **Tomorrow**, then dates (`groupByDay`). Reschedule and cancel requests open Dialogs. "New meeting" only with `submit_outside_meeting`.
- Live location is shown honestly with `liveLocationState()`: **consent** (permission off or not granted), **live** (last reading ≤ 90 s, the relay's stale threshold), **stale**, **unavailable**. Copy states the reading's age and never claims the person is at the meeting.
- `canStart` opens Start 60 minutes before the meeting (`START_WINDOW_MINUTES`); the form's notice says the same.

## CRM daily tasks behaviour

### Ads & WhatsApp Campaign
- Requires N valid social media URLs (count configured by admin, default 3).
- Each URL must be a recognised social media link (Facebook, Instagram, TikTok, Snapchat, WhatsApp, etc.).
- Duplicate URLs across slots are rejected immediately.
- Post date verification is deferred to the server phase — the form does not ask the user to self-report the date.

### Projects in Market (Knowledge task)
- Minimum target: 2 assessments per day (admin-configurable, minimum enforced at 2).
- Unlimited submissions allowed — "Add more" button always visible.
- Form opens directly (no mode selector). Fields use the config from `lib/crm-task-config.ts`.
- **19 fields in order:**
  1. Project Name* (text)
  2. Company Name* (text)
  3. Previous Projects or Owner History* (textarea)
  4. Location* (textarea)
  5. Project Acres* (textarea)
  6. Project Details & Facilities* (textarea)
  7. Unit Types* (textarea)
  8. Prices & Acres* (textarea)
  9. Payment Plan* (textarea, full-width)
  10. Finishing Type* (dropdown: Fully Finished Furnished / Fully Finished / Semi Finished / Flexi Finished / Core, Shell)
  11. Construction* (dropdown: Ready / Off Plan / Construction in Progress) — stacked under Finishing Type
  12. Delivery Date* (date picker, full-width)
  13. Maintenance (textarea, optional)
  14. Engineering Consultant (textarea, optional)
  15. Management & Operations (textarea, optional)
  16. Terms of the Operating Contract (textarea, optional)
  17. Selling Points* (textarea)
  18. Weakness Points* (textarea)
  19. Additional Notes (textarea, optional, full-width)
- All fields marked `*` are required visually but submission is never hard-blocked.
- Text/dropdown/date fields (1, 2, 10, 11, 12) have no mic button — typing/selection only.
- All textarea fields show a mic button for per-field voice-to-text (Arabic or English). Transcribed text is editable. Voice language toggle appears at top of form when speech recognition is available (Chrome/Edge).
- `Owner` field is disabled in DEFAULT_FIELDS (not shown).

### Field config system (`lib/crm-task-config.ts`)
- `KnowledgeFieldConfig` has: `key`, `labelEn`, `enabled`, `required`, `fieldType` (`"text" | "date" | "dropdown" | "textarea"`), `options`, `layout` (`"full" | "right"`).
- `layout: "full"` → spans both grid columns. `layout: "right"` → groups consecutive right-layout fields into one flex column paired with the preceding left field.

## Deductions & Bonuses

- **`CRMAdjustment`** (`lib/crm-store.ts`): canonical manager-entered deductions and bonuses. Fields: `id`, `employeeId`, `employeeName`, `date`, `kind` ("deduction"|"bonus"), `days` (0.25/0.5/1/2/3), `note`, `createdBy`, `createdAt`.
- `addAdjustment()` mirrors records into `CRMDeduction` store with `kind` and `createdAt` for finance/attendance consumers.
- `adjustmentTotals(employeeId, year, month)` returns `{ deduction, bonus, net }` in day units.
- **`CRMDeduction`** (`lib/crm-store.ts`): also fed by extra tasks with `deductionDays > 0`. Optional `kind` field ("deduction"|"bonus") — legacy records without it are treated as deductions. Optional `createdAt` for timestamp display.
- **Delay deductions**: computed from `calcDelayMinutes` + `deductionForDelay` from `lib/work-schedule.ts`.
- All types surfaced in:
  - Attendance Today sidebar: separate "Deductions today" (rose) and "Bonuses today" (emerald) cards with timestamps
  - Attendance Month view: 3 stat tiles — Deductions / Bonuses / Net Balance; calendar cells show `−Xd` and `+Xd` pills
  - Finance per-employee: same 3-tile layout
  - Finance all-employees table: Bonus + Net Balance columns
  - CRM Daily Tasks: Performance Evaluation chip strip (bonuses/deductions only; extra tasks are in the main task list)

## Extra tasks (admin-assigned)

- `ExtraTask` has `note`, `assignedDate`, `deductionDays`, `acknowledged`, `createdAt`.
- Extra tasks for today appear as **numbered task cards** in the CRM Daily Tasks main list (clipboard icon, "Done" button).
- Desc line shows "Assigned by manager at HH:MM" and optional deduction note.
- If `deductionDays > 0`, a `CRMDeduction` entry is also created (feeds finance/attendance).
- Assign Extra Task modal supports side-by-side Deduction and Bonus pickers (3-col grid: None / ¼ day / 0.5 day / 1 day / 2 days / 3 days).

## Lead sources

`LEAD_SOURCES` in `lib/leads-store.ts` (flat list): Facebook Ad, Instagram Ad, TikTok, Snapchat, WhatsApp Campaign, Walk-in, Referral, Previous Client, Cold Call, Exhibition / Event, Other.

## Client Requests (`/crm/requests`, `components/crm-requests-workspace.tsx`)

- Rules in `lib/client-requests.ts` (tested): `visibleRequests` (own only; viewers who can open Team Pipeline — CEO / Owner, Sales Manager — may pick a salesperson or "All salespeople", default **My requests**), daily target status per person per day (`On target` / `In progress` today / `Missed target` past day; target = `requestsTarget` from `lib/crm-task-config.ts`), `filterRequests` (search client/phone digits/salesperson/source/budget/feedback, status, inclusive date range, salesperson), `sortRequests` (date, salesperson, client, source, budget via `parseBudget`, status), `groupByDate`.
- UI: PageHeader + New request; today tile (team view: salespeople on target); Toolbar (search, status, From/To DatePickers, salesperson for managers, sort select below 1024 px, Clear filters); `RequestsTable` (sortable headers with `aria-sort`) at ≥1024 px, `RequestCard`s grouped by day below; detail in `RequestDetailsSheet`; EmptyStates per case; `RequestsSkeleton` while loading.
- New request form is built on FormField / Input / Radix Select (grouped `LEAD_SOURCE_GROUPS`) / Textarea; all five fields stay required and missing ones are named instead of a silently disabled button.
- WhatsApp in request cards goes through `ClientContact` (`toWhatsAppNumber`).
- **Salesperson filter (everywhere):** `<SalespersonFilter />` (`components/crm/salesperson-filter.tsx`, Radix Select) with options from `salespersonOptions()` (`lib/salesperson-filter.ts`, tested): optional leading options, then the one label **All salespeople** (value `all`), then each person once. Used by Client Requests, Team Pipeline › Requests / Meetings, Deals and Sales Targets.

## CRM Task Rules (Settings › CRM Task Rules)

- Lives at `/admin?tab=task-rules` (`components/admin/task-rules/`); `/crm/settings` redirects there and has no sidebar item. Pure rules in `lib/crm-task-rules.ts` (tested): target limits (requests 1–20, meetings 1–10, Projects in Market 2–10, ads links 1–5), schedule summary, unsaved-change check, reset summary.
- Sections: Daily targets (named steppers; ads links only while Ads is active), Active tasks (Switch), Projects in Market form (table ≥1024 px, cards below), Custom tasks (collapsible cards; recurrence radiogroup; integrity lock links to Settings › Locks). Ids from `uid()`.
- Edits stay local until **Save** in the sticky `SaveBar` (`components/admin/shared/save-bar.tsx`, Discard, leave-page warning). Reset and task delete ask first (`ConfirmDialog`); the config shape and storage key are unchanged.
- Locked Assessments live in Settings › Locks.

## Validation and commands

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test
npm.cmd run build
docker compose --env-file .env.example config
```

The repo path contains `&`, which breaks npm's `.cmd` shims, so scripts call `node ./node_modules/...` directly. Tests are Vitest (`lib/**/*.test.ts`, node environment, `TZ=Africa/Cairo` pinned in `vitest.config.ts`).

**Before any `npm run build`**: stop the OpsHub dev/standalone servers first. Stale servers keep `.next/standalone/node_modules` DLL files locked on Windows, which silently blocks the build after the banner line. Stop them again when done. Do **not** use `taskkill /F /IM node.exe` — it kills Claude Code, VS Code tooling, and other Node processes. Kill only the servers you started, by port:

```powershell
# Dev server runs on 3000; standalone (next start) runs on 3001.
Get-NetTCPConnection -LocalPort 3000,3001 -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

**Screenshots**: use `npm run dev` for speed; `npm run build` once at the end as the final gate. Only one script: `scripts/screenshots.mjs` — pass `--phase 5a|5b|6|7` (7 keys: `shell`, `chat`, `supplies`, `profile` for Step A; `public` for Step B; output `docs/screenshots/phase-7/`) and optionally `--pages key1,key2` (6 keys: `lifecycle`, `targets`, `client-requests` reusing the 5b suites; `admin`; `recruitment`; `shell` (chat placement); `hr`, `profile`, `requests` (My Requests); `attendance`, `finance` (6d: fixture check-ins, geolocation, fixed-clock late dialog; overflow also checks the shell's inner scroll container); focus-return checks via `checkFocusReturn`; output `docs/screenshots/phase-6/`) (5b keys: `perf`, `meetings`, `approvals`, `lifecycle`, `targets`, `requests`; the meetings/approvals/lifecycle/targets/requests suites also log any sideways overflow, and lifecycle/targets/requests log console errors). Phase 8 keys (output `docs/screenshots/phase-8/`): `public` (Phase 7 suite), `exam` (timed exam: rules, countdown warning, time up; fixtures `exam_fixture_timed|warning|timeup`), `apply` (restored draft, month/year selects), `contact` (POSTs the support contact with `SETTINGS_KEY`, default `phase8-screenshot-key`, then footer + Settings › Company), `pages` (Deals, Notifications, Leads, Settings), `arabic` (Arabic chat message), `a11y` (axe WCAG 2.1 A/AA light + dark, h1 count, focus ring on 30 Tab stops, reduced motion, 390 px overflow naming the culprit; `A11Y_ROUTES` narrows; report `a11y-report.json`). Never create one-off screenshot scripts.

### Docker (Phase 8 B3)

`NEXT_PUBLIC_*` values are inlined into the bundle **at build time**, so they are build args: `Dockerfile` declares `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_DEMO_MODE`, `NEXT_PUBLIC_SUPPORT_PHONE`, `NEXT_PUBLIC_SUPPORT_EMAIL` and `compose.yaml` passes them from `.env` (`build.args`). Change one → `docker compose build web`. Run-time env (restart is enough): `OPSHUB_SETTINGS_KEY`, `OPSHUB_DATA_DIR` (`/app/data` in the image) and the support fallbacks, which the settings route reads at run time. Server-stored settings live in the named volume `opshub_data` mounted at `/app/data`; `data/` is in `.dockerignore`, so no local settings are baked into an image. The runner runs as `node`.

**Prebuilt method** (fast, no image build; uses the standalone output of a local `npm run build`, which inlined the `NEXT_PUBLIC_*` values from `.env.local` / the shell at that time):

```powershell
docker run -d --name opshub-web-local -w /app -p 3000:3000 -e NODE_ENV=production -e PORT=3000 -e HOSTNAME=0.0.0.0 -e OPSHUB_DATA_DIR=/app/data -e OPSHUB_SETTINGS_KEY=<12+ characters> -v opshub_data:/app/data -v "${PWD}\.next\standalone:/app" -v "${PWD}\.next\static:/app/.next/static" -v "${PWD}\public:/app/public" node:24-alpine node server.js
```

Mount `opshub_data` (or a host folder) on `/app/data` in every method, or Settings › Company changes are lost with the container.

## Meetings behaviour (additional)

- **Date policy (final):** `OutsideMeetingForm` allows **today** as the earliest date (local date, `min={todayISO()}`); same-day requests stay allowed. `validateMeetingForm` rejects past dates and reports every invalid field at once (zone is required).
- `MeetingForm` (quick CRM log) has an after-hours guard using `loadWorkSchedule()`: if today's current time ≥ `endHour:endMinute` for the current day, the form shows a blocked card instead of the input fields. The guard is **on**. The logged visit records the identity's real role.
- `DetailsDialog` (`components/meetings/details-dialog.tsx`, built on the Dialog primitive) is re-exported from `meetings-workspace.tsx` so other workspaces can open the full meeting summary.
- Team Performance (`crm-performance-workspace.tsx`) meeting cards show a **View** button that opens `DetailsDialog` with the full summary (client, location, schedule timestamps, outcome notes, expenses, receipts).
- Meeting cards in performance always show a Notes/Outcome row: `outcomeNotes` takes priority over `notes`; falls back to *No notes* italic placeholder.

## Identity switcher & GlobalIdentity

- `lib/identity-store.ts` — `GlobalIdentity` type (`employeeId`, `employeeName`, `employeeRole`, `department`). `resolveIdentityId()` decides who is active: no session → nobody; demo mode + CEO / Owner session → the switched id (`opshub_current_user_id`) if set; otherwise the session user. `loadIdentity()` applies it against `loadEmployees()`. `saveIdentity(id)` persists and fires `IDENTITY_EVENT`. Tested in `lib/identity-store.test.ts`.
- `lib/demo-mode.ts` — `isDemoMode()` reads `NEXT_PUBLIC_DEMO_MODE` (default `false`, documented in `.env.example`; inlined at build time). The switcher is shown only in demo mode and only to a CEO / Owner session (`canUseIdentitySwitcher`).
- `components/identity-context.tsx` — `IdentityProvider` wraps the app; `useIdentity()` hook gives every component the current user. On mount it calls `seedDemoData()` then hydrates from `loadIdentity()`. Listens to `IDENTITY_EVENT` to react to switcher changes.
- Default identity is the empty `GUEST_IDENTITY` (no role, no access) until the session is read.
- `lib/demo-seed.ts` — seeds rich scenario data for every role on first load (flag `opshub_demo_seed_v7`). Designated "rich day" users per role: Broker → `ahmed-khalil`, Sales Manager → `omar-nasser`, Ops Admin → `youssef-tarek`, Marketeer → `adam-wael`, Finance → `layla-hassan`, CEO → `karim-mansour`. Second user per role stays "fresh" for empty-state demos.

## Employees store (`lib/employees-store.ts`)

- `Employee` type: `id`, `name`, `role`, `department`, `status`, `email`, `location`, `joined`, `title?`, `employeeCode?`, `salary?`, `phone?`, `address?`, `manager?`, `nationalId?`, `birthDate?`, `probationEndDate?`, `probationOutcome?`, `probationDecidedAt/By/Notes?`, `photoData?`, `idFrontData?`, `idBackData?`, `welcomeToken?`, `createdAt?`, `lastSeen?`.
- `ROLES_LIST`, `DEPARTMENTS_LIST`, `STATUS_LIST` are canonical enumerations used by admin forms and permission checks.
- `loadEmployees()` seeds from `mock-data` on first load, migrates legacy role names (`ROLE_ALIASES`) and purges removed employee IDs (`REMOVED_EMPLOYEE_IDS`) automatically.
- `addEmployee()` auto-generates a slug id from the name. `updateEmployee()` / `deleteEmployee()` update the persisted array.
- `probationEndDate` — ISO date, auto-filled as start date + 3 months when creating an employee from a job application. Probation badge shown in the employee profile header when set and no `probationOutcome` recorded yet.

## Role-based permissions (`lib/permissions-store.ts`)

- `PERMISSION_DEFS` lists all permission keys: `submit_outside_meeting`, `submit_excuse`, `submit_leave`, `approve_outside_meeting`, `hr_manage`, `salary_view`, `payroll_manage`, `payroll_close`, `payroll_reopen` (Phase 6e; `approve_excuse` retired), `view_team_attendance`, `manage_zones`, `unlock_attendance`, `users_manage` (Phase 7 A3), `manage_all_leads`, `view_lead_timeline`, `view_lead_rating`, `supplies_view_all`, `supplies_manage`, `supplies_view_cost`.
- `DEFAULT_PERMISSIONS` maps every default role to its baseline flags. Saved overrides in `localStorage` are merged on load so admin edits survive reloads.
- `loadRoles()` returns the live roles list (default roles + any user-added roles stored under `opshub_roles`).
- `hasPermission(role, key)` is the single truth-check used by components.
- Every switch is enforced; `PERMISSION_DEFS[].appliesTo` names the screen and is shown in Settings › Roles:
  `submit_outside_meeting` → Client Meetings "New" buttons · `submit_excuse` / `submit_leave` → Excuse / Leave tabs in My Requests · `approve_outside_meeting` → `/approvals` route · `hr_manage` → `/hr`, HR › Approvals decisions, profile people data (`isPeopleDataRole`), announcements, Month end summary · `salary_view` → Finance › Salaries · `payroll_manage` / `payroll_close` / `payroll_reopen` → Finance › Month end · `view_team_attendance` → Finance › Employees Attendance · `manage_zones` → Settings › Zones · `unlock_attendance` → Settings › Locks › Attendance · `users_manage` → profile "Create login account" / "Send welcome link" / new welcome link, Settings › Users › "Send password reset link / welcome link" and the first-password field (Phase 7 A3: replaced the fixed `LOGIN_MANAGER_ROLES` list; on for CEO / Owner and Operations Admin only, so Sales Manager and Finance lost it; matrix group "Sign-ins") · `manage_all_leads` → Leads edit/delete · `view_lead_timeline` / `view_lead_rating` → lead detail · `supplies_*` → Office Supplies.
- A new switch must be wired to a screen in the same change, or hidden with the note "Available after backend phase".

## Access control (`lib/access.ts`)

- `ROUTE_ACCESS` holds one rule per route in `app/(app)` (`{ roles }` or `{ permission }`); the most specific prefix wins and **unknown routes are denied**. Add a rule whenever you add a page.
- The app shell uses `canAccessRoute(pathname, role)` for both the sidebar and the route guard; a denied route renders `<NoAccess />`. Nothing renders until the session check (`app/(app)/layout.tsx`) and identity hydration have finished.
- Legacy routes are HTTP redirects from `next.config.ts` (list and tests in `lib/legacy-redirects.ts`; the page files keep a `redirect()` fallback; not in `ROUTE_ACCESS`): `/crm/settings` → `/admin?tab=task-rules`; `/settings` → `/hr?tab=office-schedule`; `/employees` → `/hr?tab=employees`; `/employees/[id]` → `/profile?employeeId=[id]`; `/bookings`, `/meetings/[id]`, `/meetings/request` → `/meetings`; `/field-agents`, `/management/meetings` → `/client-lifecycle?tab=meetings`; `/management/requests` → `/client-lifecycle?tab=requests`; `/crm` → `/crm/tasks`; `/job-applications` → `/hr?tab=recruitment`; `/requests/excuse?tab=attendance` → `/attendance`, any other `/requests/excuse?…` → `/requests?…` (query kept; `has` conditions; the frozen Home links rely on it).
- `/client-lifecycle` (sidebar and page title **Team Pipeline**, `components/client-lifecycle-workspace.tsx`) reads and writes `?tab=requests|meetings|deals|targets` (`router.replace`; unknown → requests, `lib/client-lifecycle.ts`). Radix Tabs at ≥768 px, a Select below. Requests and Meetings tabs have search + From/To date range + Clear filters (`filterRequests`; `filterTeamMeetings` / `meetingMatchesSearch` in `lib/client-lifecycle.ts`) and a Skeleton while loading. Tab bodies render no heading of their own (`DealsWorkspace` / `SalesTargetWorkspace` take `embedded`); Requests and Meetings are a Table at ≥1024 px and cards below (Requests share `RequestsTable` / `RequestCard` / `RequestDetailsSheet` from `components/crm/` with CRM › Client Requests; `ClientContact` / `MeetingPlace` / `DetailsDialog readOnly` from `components/meetings/`).
- Notifications whose link the viewer cannot open are dropped (`getNotifications` filters by `canAccessRoute`).
- Prototype only: rules run in the browser against the switchable identity; the backend phase must enforce them server-side.

## Server-stored settings (Phase 8 A1) — the first setting not kept in the browser

- **Why:** public pages open on candidates' own phones, where an admin's localStorage does not exist. The support contact (WhatsApp number, email) is therefore saved on the server.
- **Where:** `<OPSHUB_DATA_DIR or ./data>/settings.json` (`data/` is git-ignored and a Docker volume), written atomically (temp file + rename) by `lib/server/settings-file.ts` (Node only).
- **API:** `app/api/settings/company/route.ts`. `GET` is public and returns `{ contact, saved, fallback, saving }`; each saved field wins, `NEXT_PUBLIC_SUPPORT_PHONE` / `NEXT_PUBLIC_SUPPORT_EMAIL` are the fallback, and nothing set means nothing shown. `POST` validates (`validateCompanySettings` in `lib/company-settings.ts`; WhatsApp via `toWhatsAppNumber`, 10–15 digits; email) and needs the header `x-opshub-settings-key` = `OPSHUB_SETTINGS_KEY` (SHA-256 + `timingSafeEqual`). **Temporary until the backend phase** (decision 2026-12-15): server-only (never `NEXT_PUBLIC_`; a `NEXT_PUBLIC_…SETTINGS_KEY` turns saving off), long and random (`settingsKeyProblem`: ≥ 32 characters, ≥ 10 distinct, no placeholder words; the server log names the problem, never the key), listed empty in `.env.example`. Without a usable key, saving is off (503). The screenshot `contact` step needs `SETTINGS_KEY` (no default). Tested in `lib/company-settings.test.ts` (rules, file, key, route).
- **Who:** Settings › Company is shown only with `users_manage` (CEO / Owner, Operations Admin). Because sign-in is still client-side, **the server cannot verify the signed-in user**: the settings key is what actually protects the write. The admin types it once per tab session (sessionStorage `opshub_settings_key`). `updatedBy` is the name the browser sends, and the change is audit-logged in the browser (`company_settings_changed`, old → new).
- **Backend phase:** becomes a `settings` row (key, JSON value, updated_by, updated_at) behind the same GET / POST contract; POST then checks the server session for `users_manage` and the settings key is retired.

## Authentication (prototype)

- Client-side login (`/login`) with sessions in `localStorage`. Passwords are stored **only** as PBKDF2-SHA256 digests (`lib/password.ts`, 100k iterations, 16-byte salt). Never store, seed or compare plaintext.
- `lib/seed-credentials.ts` holds digests for one demo account per role; all have `mustChangePassword: true`. The shared demo password is handed out of band, never committed.
- Any plaintext `password` left by older builds is hashed and deleted on load (`migrateLegacyPasswords`, `lib/password-migration.ts`); those accounts must change their password.
- "Has a login" is derived from the digest (`hasLoginCredential`), never from a stored flag (`hasUserAccount` is deprecated and unread).
- Inactive employees cannot sign in: `authenticateUser` → `verifySignIn` (`lib/sign-in.ts`, tested) checks the password first, then the status; the screen always says "Incorrect email or password." and only the auth audit names the reason. `app/(app)/layout.tsx` re-checks the session with `sessionGate` on load, on focus, on `storage` changes and every 30 s: a deactivated employee's session is cleared (`session_ended_inactive` audit event) and they land on `/login?ended=1`; a deleted employee's session counts as signed out.
- `/forgot-password` shows the same neutral message for every input. Settings › Users › row menu › "Send password reset link" opens `ResetLinkDialog`: it issues a single-use reset link (welcome token) and sends it on WhatsApp.

## Leads CRM (`lib/leads-store.ts`, `components/leads-workspace.tsx`)

### Data model
- `Lead`: `id`, `clientName`, `clientNumber`, `interestType` (`LeadInterestType`), `interestDetails`, `budget`, `unitType?`, `project?`, `source` (`LeadSource`), `channel` (`LeadTeam`: `"Marketing Organic" | "Marketing Campaigns"`), `submittedById/Name`, `assignedToId/Name/ById/ByName/At`, `status` (`LeadStatus`), `starRating` (0–5), `leadDate`, `notes`, `lastActionType/Date`, `nextActionDate`, `createdAt`.
- `LeadAction`: `id`, `leadId`, `actionType` (`LeadActionType`), `stageDate` (ISO datetime for next action), `answered`, `comment`, `replies` (`ActionReply[]`), `createdById/Name`, `createdAt`.
- `LeadNote`: freeform note per lead, independent of actions.
- `StageChange`: audits every status transition (`fromStatus` → `toStatus`, `changedById/Name`, `changedAt`).

### Statuses & action types
- Statuses: `Fresh → New → Contacted → Qualified → Disqualified / Won`
- Action types: `No Answer`, `No Answer At All`, `Follow up`, `Follow up to meeting`, `Rotation Fresh Leads`, `Meeting`
- `addAction()` auto-advances status: answered action on Fresh lead → New; answered on New → Contacted.
- `assignLead()` auto-advances Fresh → New on first assignment; never regresses a Contacted/Qualified/Won lead.

### Visibility rules (`getVisibleLeads`)
- **Full access** (CEO / Owner, Sales Manager): all leads.
- **Operations Admin**: all leads with full numbers, **read-only** (`isLeadsReadOnly`): no status changes, actions, notes, replies, ratings, assignment, asks, imports, new leads, edits or deals; may export CSV. Opening an urgent lead does not clear the broker's block.
- **Finance**: no Leads access at all (route, sidebar, notifications). Finance works from Deals.
- **Marketeer**: only their own submitted leads (sales feedback visible on detail).
- **Broker**: only leads assigned to them.

### Utilities
- `checkDuplicatePhone(phone, excludeId?)` — normalises phone numbers before comparing; prevents double entry.
- `importLeads(rows)` — bulk import with duplicate-phone detection; unrecognised source values fall back to `"Other"`.
- CSV export (Leads toolbar) is limited to CEO / Owner, Sales Manager and Operations Admin (`canExportLeads`); it exports the filtered list.
- `leadStats(leads)` — returns `{ total, fresh, contacted, qualified, won, unassigned, organic, campaigns, overdue }`.
- 20 seed leads + 10 seed actions loaded once per browser (`opshub_leads_seeded_v1`). Legacy removed-broker IDs are remapped via migration flag `opshub_leads_migrated_removed_brokers_v1`.

### Urgent assignment flow (`assignmentUrgent` / `assignmentViewed`)
- `Lead` has two optional flags: `assignmentUrgent?: boolean` and `assignmentViewed?: boolean`.
- **Block**: broker cannot open other leads until they open every urgent lead (`assignmentViewed` not set). Opening an urgent lead sets `assignmentViewed: true` — block is lifted, amber highlight stays.
- **Highlight**: amber row highlight + "NEW" badge persists until the broker records an action or note, at which point both flags are cleared.
- Urgent leads sort to the top of the broker's lead list automatically.
- `addAction()` and `submitNote()` in `leads-workspace.tsx` both clear `assignmentUrgent` and `assignmentViewed` on submit.

### Lead Ask system (`lib/lead-ask-store.ts`, `components/lead-ask-popup.tsx`)
- `LeadAsk`: `id`, `message`, `targetIds` (`string[] | "all"`), `createdById/Name`, `createdAt`, `responses` (`LeadAskResponse[]`), `closed?`.
- `LeadAskResponse`: `employeeId`, `employeeName`, `answer` (`"ready" | "not_ready"`), `respondedAt`.
- **Popup** (`LeadAskPopup`): shown to targeted Broker/Marketeer employees only. Creator never sees their own ask. Non-sales identities clear the popup immediately on identity switch. After answering "ready", broker is routed to `/leads`.
- `getPendingAskForEmployee(id)` — excludes closed asks, the creator's own ask, and already-responded asks.
- `getActiveAsk()` — returns the first non-closed ask.
- `onLeadAsksChanged(cb)` — subscribes to `opshub_lead_asks_changed` custom event.
- **Auto-open responses**: leads-workspace watches the active ask's response count; when a new response arrives the Responses panel opens automatically for managers.

### Manager assign/reassign workflow
- **Leads page toolbar** (managers only): **Assign** button (unassigned leads only) + **Reassign** button (assigned leads only, excluding selected agent's own leads).
- Both modals share the same layout: agent picker (ready-from-ask agents highlighted in emerald with READY badge, sorted first) → search bar → lead list with assignee shown in amber.
- **Reassign modal**: shows placeholder "Select an agent above" until an agent is picked; excludes leads already owned by the selected agent.
- **Ask Responses sub-panel**: clicking "Assign leads" next to a ready agent opens an inline sub-panel with All leads / Unassigned toggle + search + lead list showing current assignee.
- **App-shell floating banner**: appears on any page when `readyAsk` has at least one "ready" response. "Assign →" opens an inline modal (no navigation). If only one ready agent, they are auto-selected and "Unassigned" tab is the default.
- All assign/reassign calls use `assignLead(leadId, agentId, agentName, managerId, managerName, urgent?)`.
- Leads already assigned to the selected agent are always hidden from the list in all modals.

### Cross-component communication (custom DOM events)
- `workspace:reset:/leads` — dispatched by sidebar nav click on the Leads link; resets the workspace to list/dashboard view.
- `leads:open-responses` — opens the Ask Responses panel for managers (used by app-shell banner).
- `opshub_leads_changed` — dispatched by `saveLeads()`; Home dashboard and other consumers subscribe via `onLeadsChanged(cb)`.
- `opshub_lead_asks_changed` — dispatched by `save()` in lead-ask-store; popup and banner subscribe via `onLeadAsksChanged(cb)`.

## Deals (`lib/deals-store.ts`, `components/deals-workspace.tsx`)

- `Deal`: snapshot of client, property (`projectName`, `developerName`, `unitType`, `unitNumber`, `area`), pricing (`unitPrice` EGP), developer commission (`developerCommissionPct`, `developerCommissionAmount`), `parties` (`CommissionParty[]`), `companyNet`, `dealStatus` (`Reservation | Contract | Paid | Cancelled`), `reservationDate`, `contractDate`, `notes`.
- `CommissionParty`: `role` (`Sales | TeamLeader | Supervisor | MarketingAgent`), `employeeId/Name`, `pct`, `amount`.
- **Commission math**: `developerCommissionAmount = unitPrice × developerCommissionPct / 100`; each party `amount = devCommission × party.pct / 100`; `companyNet = devCommission − Σ(party amounts)`.
- `Sales` party is always required; `TeamLeader`, `Supervisor`, `MarketingAgent` are optional.
- Organic-source leads (`isOrganicLead()`) typically include a `MarketingAgent` party.
- `onDealsChanged(cb)` fires a `CustomEvent` when deals are written — components subscribe to stay in sync.
- Deal date for target attribution: `contractDate` when set, else `reservationDate`.
- `getDealByLeadId(leadId)` — look up whether a lead already has a deal (prevents double-entry).
- **Visibility** (`lib/deals-access.ts`, tested): CEO / Owner, Sales Manager, Finance → all deals, full figures, may create/edit/delete. Operations Admin → all deals, every commission figure hidden. Broker → deals where they are Sales, TeamLeader or Supervisor; own commission line only. Marketeer → deals from leads they submitted or where they are MarketingAgent; own line only. Redaction happens before rendering (`visibleDealsFor`).
- `createdById/Name` is the signed-in user; edits keep the original creator. A deal from a lead defaults its Sales party to the lead's assignee.
- `getSalesEmployees()` reads active Sales employees from the live store (pickers, Sales Targets). `SALES_EMPLOYEES` (static seed list) remains only because the Home dashboard uses it.

## Sales Targets (`components/sales-target-workspace.tsx`)

- Targets are defined in `lib/deals-store.ts`: `QUARTERLY_SALES_TARGET_EGP = 50M`, `MONTHLY_SALES_TARGET_EGP = ~16.67M`, `YEARLY_SALES_TARGET_EGP = 200M`.
- `salesProgressForPeriod(deals, period, year, month?)` — returns per-sales-employee `{ value, target, pct }` for month / Q1-Q4 / year.
- `salesTargetProgress(deals, reference)` — legacy helper returning month + quarter progress side by side.
- Screen rules in `lib/sales-targets.ts` (tested): `periodRange`, `periodTitle`, `targetForPeriod`, `dealsInPeriod` / `dealCounts` (Cancelled and Pending approval never count; date = contract, else reservation), `teamTotals` / `totalsOf` (achieved, target, remaining, above, uncapped %), `rankByAchievement` (by % of target, then volume, then name), `progressTone`.
- UI: period picker (Month / Q1–Q4 / Year, month select, year navigator); team total at the top (achieved / target / remaining / %); per salesperson a bar, % and full tabular EGP, ranked (no rank until they have volume). Table at ≥1024 px, cards below; `EmptyState` when no deal counts in the period; one person selected adds a month/quarter breakdown. `embedded` hides the PageHeader inside Team Pipeline.

## Competition leaderboard (`lib/competition-config.ts`, `components/home-competition-section.tsx`)

- Admin enables per-metric cards on the Home page. Each metric has an expiry: `7 | 14 | 30 | "forever"` days. `null` = disabled.
- Metrics: `attendance`, `tasks`, `projects`, `leads`, `calls`, `requests`, `meetings`, `deals`.
- `loadCompetitionConfig()` / `saveCompetitionConfig()` — `localStorage` key `opshub_competition_config`. `setCompetitionMetric(metric, duration)` is the atomic toggle.
- `isMetricEffective(cfg, metric)` checks whether a card should render (not null, not expired). `daysRemaining(cfg, metric)` returns days left or `null` for "forever".
- `onCompetitionConfigChanged(cb)` fires on save — Home page re-renders live when admin changes settings.

## Notifications (`lib/notifications.ts`)

- `getNotifications(identity)` returns up to 20 `AppNotification` items derived entirely from live `localStorage` — no server call.
- `AppNotification`: `id`, `title`, `desc`, `time` (relative string), `unread`, `href?`, `tone?` (`default | success | warning | danger`).
- Sources (by role):
  - **All employees**: decisions on their submitted visit/excuse requests; extra tasks assigned to them; bonuses/deductions applied to them.
  - **Sales (Broker)**: newly assigned leads; overdue follow-ups (collapsed into one item).
  - **Management** (CEO / Owner, Sales Manager): pending visit + excuse approvals; fresh unassigned leads.
  - **Sales (submitter)**: lead actions added by others on their submitted leads.
  - **HR/Management (recruitment)**: new applications received; applications awaiting decision; expired application links; links expiring within 2 days; accepted candidates with start date within 14 days who have missing required documents; probation ending within 7 days or ended within 3 days.

## Live location relay (`app/api/meetings/[id]/location/route.ts`, `lib/live-location.ts`)

- Next.js Route Handler at `POST /api/meetings/[id]/location` — agent device pushes GPS position (`lat`, `lng`, `accuracy?`).
- `GET /api/meetings/[id]/location` — admin browser reads latest position + trail (`TrailPoint[]`, max 80 points).
- Server-side storage: in-process `globalThis.__opshubLive` Map (`LiveLoc`). Survives requests within one server process; resets on restart. Comment in source shows how to swap for Redis (already in Compose) with the same key/response shape.
- Stale threshold: 90 s — `ageMs > 90000` → `stale: true` in GET response.
- Client helpers in `lib/live-location.ts`: `postLiveLocation(meetingId, lat, lng, accuracy?)` and `fetchLiveLocation(meetingId)`. Both are silent on failure (mobile app will use the same endpoints).

## Attendance store (`lib/attendance-store.ts`)

- Extracted shared helpers used by both `AttendanceWorkspace` and `MeetingsWorkspace`.
- `AttendanceStamp`: `at` (ISO), `employeeId?` (Phase 6d: who stamped; set by Attendance and both meeting writers), `distance`, `accuracy?`, `waived`, `kind?` (`"office" | "field"`), optional `meetingId`, `meetingZone`, `projectName`, `lat`, `lng`.
- Records are kept **per person per day** (Phase 6e A3): `opshub-demo-attendance:<employeeId>:<YYYY-MM-DD>`. The old per-day key `opshub-demo-attendance-YYYY-MM-DD` keeps only stamps that name nobody (one-time move `migrateAttendancePerPerson`, flag `opshub_attendance_per_person_v1`, tested); Finance counts them for no one, the own page shows them (`readAttendanceRecord` merges; `writeAttendanceRecord` never moves them). A call without an employee id means the signed-in person (the frozen Home dashboard relies on it). Readers: `loadOwnMonth`, `loadPersonMonth`, `loadUnattributedMonth`.
- `DayRecord`: `{ checkIn?, checkOut?, deductionNote?, earlyNote?, lateChoice?: "deduct", earlyChoice?: "deduct" }`.
- `writeAttendanceRecord()` dispatches `ATTENDANCE_CHANGED` custom event so components can react without polling.
- `recordMeetingCheckOut(meetingId, zone, project, lat?, lng?, employeeId?)` — called when an outside meeting is closed; creates a field checkout stamp if none exists for the day.

## Office Supplies (`lib/office-supplies-store.ts`, `components/supplies/`) — Phase 6e

- `components/office-supplies-workspace.tsx` re-exports `SuppliesWorkspace` from `components/supplies/supplies-workspace.tsx` (page wrapped in Suspense).
- `OfficeSupplyRequest`: `id`, `employeeId`, `employeeName`, `employeeRole`, `items` (`SupplyItem[]`), `urgency` (`"Normal" | "Urgent"`), `status` (`SupplyStatus`: `"New" | "In Progress" | "Done" | "Cancelled" | "Withdrawn"`), `adminNote`, `cost?`, `doneAt?`, `withdrawnAt?`, `updatedById/Name`, `createdAt`. `SupplyItem`: `name`, `quantity`, `notes`. Storage key and events unchanged.
- UI: PageHeader with New request ("New" on phones), status Tabs with counts synced with `?tab=` (`parseSupplyTab` / `supplyTabParam`), Toolbar (search, urgency, requester), sortable `SuppliesTable` (`SortableHead`) ≥ 1024 px and `SuppliesCards` below, show-more by 20, `SuppliesSkeleton`, EmptyStates, a visible `role=status` line after changes. `RequestFormDialog` (items named when invalid), `RequestDetailsSheet`, `StatusControl` (Radix Select; moving to Done opens a cost Dialog), delete via ConfirmDialog. Status hues in `supply-pills.tsx` (New blue, In progress amber, Done green, Cancelled slate).
- Rules in `lib/office-supplies-view.ts` (tested): `visibleSupplies`, `supplyCounts`, `filterSupplies`, `sortSupplies`, `itemsSummary`, `validateSupplyItems`, `parseSupplyCost`, `statusNeedsCost`.
- Permissions unchanged: `supplies_view_all`, `supplies_manage` (status, delete), `supplies_view_cost`. `supplyExpenses(from, to)` feeds Finance; `onSuppliesChanged(cb)`.
- **Phase 7 A1 (approved):** the requester withdraws their own request while it is **New** (details Sheet → ConfirmDialog; status `Withdrawn`, `withdrawnAt`, own tab, cyan pill; the office team cannot change it; `supply_withdrawn` audit). Marking **Done requires a cost** (0 allowed, "from stock"; `parseSupplyCost` refuses empty). The office team writes a **note** in the details Sheet (`adminNote`, ≤ 500 characters, empty clears it); the requester reads it there. Done stamps `doneAt`: a request marked Done again counts **once, at its latest cost, on its latest Done day** (`supplyExpenseTotal` / `supplyExpenseDay`; older records use `updatedAt`). Every cost change (Done again, or "Change" on a done request's cost) is audit-logged `supply_cost_changed` with "old → new EGP", actor and time. Rules `applyStatusChange` / `applyWithdraw` / `applyNote` / `canWithdrawSupply` in `lib/office-supplies-view.ts` (tested); store functions `updateRequestStatus(id, status, by, cost?)`, `withdrawSupplyRequest`, `setSupplyNote` return `{ ok, error }`.
- Still open (not approved): remove Finance's delete, supply notifications.

## Chats (`lib/chat-store.ts`, `components/chat/`) — Phase 6e

- `components/chat-workspace.tsx` re-exports `ChatWorkspace` from `components/chat/chat-workspace.tsx` (page wrapped in Suspense). Pieces: `conversation-list.tsx`, `message-thread.tsx`, `composer.tsx`, `chat-dialogs.tsx` (`NewChatDialog`, `GroupDialog`), `group-info-sheet.tsx`, `attachments.tsx`, `shared.tsx` (avatars).
- Two panes ≥ 1024 px, one pane with Back below; the open conversation is in `?c=` (push when opening, replace when switching). The top-bar panel (`components/shell/floating-chat.tsx`, 126 lines; Phase 7 A6) is built on the same pieces as /chat: `ConversationList` (own `searchId`), `MessageThread compact` (Back always shown, `headerActions` = Open in Chats + Close, no Enter hint), `NewChatDialog`, and the shared hook `components/chat/use-chat-data.ts` (load, live refresh through refs, send with failure handling, delete own message), which /chat uses too. Esc steps back thread → list → closed and returns focus to the Chats button; Esc and outside clicks inside portaled Radix layers (dialogs, menus) are left to them. "Open in Chats" → `/chat?c=<id>`. The nav badge (`use-nav-badges.ts`) and the panel both follow `onChatChanged`.
- The store listener reads the open conversation from a ref (the Phase 6e P0: a sent or incoming message did not show in the open thread); an incoming message in the open thread is marked read only when something is unread (no event loop).
- Thread: day separators (`groupMessages`, `chatDayLabel`), runs by sender with one time each, "Sent" / "Read" ("Read by all" in groups) under my last message (`readState`), `role=log`, image Lightbox, keyboard voice-note slider. Composer: Enter sends, Shift+Enter new line, IME-safe (`composerShouldSend`), 16 px on phones, 2 MB limit (`attachmentError`). Rules in `lib/chat-view.ts` (tested).
- Group creation stays with full-access roles (`isFullAccessRole`); `createDirectConversation` reopens an existing chat.
- **Group rights (Phase 7 A2, approved):** only the group's **creator** or a **CEO / Owner** edits (name, members) or deletes a group; any other member can **leave** it (Group info › Leave group, ConfirmDialog; the creator cannot leave, they delete). An edit always keeps the creator and the editor (`groupMembersAfterEdit`). Rules `canManageGroup` / `canLeaveGroup` / `canDeleteConversation` in `lib/chat-view.ts`; the store enforces them too (`updateGroupConversation(id, name, members, actor)`, `deleteConversation(id, actor)`, `leaveGroup(id, memberId)` return `false` when refused). Direct chats: either member deletes (unchanged). Tested (`chat-view.test.ts`, `chat-store.test.ts` with an in-memory localStorage).
- **Failed saves and message actions (Phase 7 A5, approved):** `sendMessage` returns `{ ok, message }`; when the browser refuses the write (storage full) nothing is stored, the message stays in the thread with the error "Not sent: this browser's storage is full…" (`FailedMessage`, `sendFailureText`; never "Sent"), and the composer keeps the draft and its attachment (`onSend` returns `false`). A failed message can be dismissed; the next successful send clears them. Each saved message has a menu (`components/chat/message-actions.tsx`; hover / focus with a mouse, always visible on touch): **Copy text**, and **Delete for everyone** on your own messages (ConfirmDialog; `deleteMessage(convId, msgId, actorId)` refuses others' messages; the list's last-message line follows via `lastMessageFields`). Tested.

## Finance dashboard (`components/finance/`) — Phase 6d Step B

- PageHeader "Finance"; Radix Tabs synced with `?tab=attendance|month-end|salaries|supplies` (`parseFinanceTab`; Attendance needs `view_team_attendance`, Month end any `payroll_*` switch, Salaries `salary_view`, Supplies `supplies_view_cost`; none → EmptyState). The chosen person and month are in the URL (`?employee=&month=YYYY-MM`, `parseFinanceMonth` / `financeQuery`, tested). Month end and Salaries: see *Attendance, excuse and deduction rules*.
- **Employees Attendance**: labelled employee Select (by id, active first), month navigator, CSV export (this person / everyone) through `lib/csv.ts` with late, manager deduction and bonus columns and a status line. An info notice says what the page can and cannot know (device-local check-ins; unattributed days are counted for nobody). Then the person's `MonthSummary`, calendar and `DaySheet` (shared with Attendance). A person with no stamp on this device that month shows "No record" days and Absent "—" instead of invented absences; a day whose stamp names nobody is "No record" for everyone (`unattributedDaySet`), never a charged absence. The CSV uses the screen's words (`calendarDay` / `CALENDAR_LABEL`: No record, Today, Holiday, Day off). Opens on the most-deducted person until one is chosen; only "Inactive" people sort last. All employees: sortable Table (`SortableHead`, totals row, Deductions / Bonuses / Net, tabular numbers) ≥ 1024 px, cards + sort Select below; "Show" scrolls to and focuses the person's month.
- **Office Supplies Expenses**: period StatTiles (Today / Month / Quarter / Year, `expensePeriods` in `lib/finance-view.ts`, `fmtEGPFull`) and a recent-fulfilled Table / cards (`recentFulfilled`, newest first) with an EmptyState linking to Office Supplies.

## HR page (`components/hr-workspace.tsx`, `components/hr/`) — Phase 6c

- PageHeader **HR** (no eyebrow). Radix Tabs synced with `?tab=` (`lib/hr-tabs.ts`, tested: `HR_TABS`, `parseHRTab`, `hrTabQuery`, `hrTabHref`; unknown → employees; leaving Recruitment drops `?application=`), a Select below 768 px, the waiting count on Approvals, the Settings unsaved-changes guard (`UnsavedGuardContext` now takes any tab key). Tab order: Employees, Recruitment, Approvals, Office & Schedule, Holidays, Announcements. Links to a tab use `hrTabHref()` (holiday notification, attendance office links).
- **Employees** (`hr/employees/`): Toolbar (search name/email/code/phone digits, department, role, status, probation), sortable Table ≥1024 px (avatar, role pill, department, status, joined, probation badge), cards below; every row opens `/profile?employeeId=`. New-hires panel (last 30 days). **Add employee** Dialog: role and department are chosen on purpose (no Broker/Sales default), email/phone/duplicate email/code checks; opens the new profile. Rules: `lib/hr-employees.ts` (tested: probation state/label, filters, sort, `validateNewEmployee`, `validateProfileEdit`).
- **Approvals** (`hr/approvals/approvals-tab.tsx`; balance, overlaps and bulk approve: Phase 6d A7): one queue for leave/excuse/letter (`lib/hr-request-items.ts`, tested: items, labels, filters, counts, sort, `decisionNoteError`, audit action names). Status chips (Waiting default) + type Select with counts + search; sortable table / cards; details in `RequestDetailsSheet`; Approve / Decline through `DecisionDialog` — **declining requires a reason** (approve note optional). Excuses follow `approve_excuse`; audit events unchanged. Shared with My Requests: `components/requests/{request-pills,request-details-sheet,decision-dialog}.tsx`.
- **Office & Schedule** (`hr/office-schedule/`): one save model for the tab — edits stay local, sticky `SaveBar` names what changed, Save validates the office first, Discard, tab/page leave guard. Saving merges into the stored schedule (holidays are never written back). Working-day `Switch` per day, Saturday radiogroup, late-arrival rules worded relative to each day's start (stored rule labels unchanged). Rules: `lib/office-schedule-form.ts` (tested).
- **Holidays** (`hr/holidays/`): year tabs open on the year of the next holiday; one weekday date column; past holidays keep only Remove; Add / Move are Dialogs with DatePicker; Remove, Reset, Send notice and Revoke notice all use `ConfirmDialog`. Notice roles unchanged (`HOLIDAY_NOTICE_ROLES` in `lib/holidays-view.ts`, tested).
- **Announcements**: who posts / pins / deletes: Phase 6d A6 below. `AnnouncementsWorkspace` takes `embedded` (no own header inside HR; `/announcements` keeps a PageHeader); compose Dialog targets everyone / a department / chosen people from the **live** employee list; delete via ConfirmDialog. Rules: `lib/announcements-view.ts` (tested).

## Employee Profile (`components/profile/`, `/profile`) — Phase 6c

- `components/employee-profile.tsx` re-exports `components/profile/employee-profile.tsx`. Own view: PageHeader "My profile"; HR view (`?employeeId=` another person; who sees what: `lib/profile-access.ts`, Phase 6d A2): the header card carries the h1, "Back to Employees", and the shell's breadcrumb/sidebar say HR (`navContextPath` / `contextBreadcrumbs` in `lib/nav-config.ts`, tested).
- Header card: photo/initials, role pill, status, probation badge, contact chips (copy, WhatsApp). HR actions: Edit (Dialog, discard prompt; role/department/status stay in Settings › Users), Create login account, Send welcome link; More menu: request all open documents, send a new welcome link (confirmed: it invalidates the old one; disabled until the employee has a usable phone, so a working link is never killed with nothing sent), change role/status in Settings. All actions are attributed to the signed-in user.
- Tabs (`lib/employee-profile.ts`, tested): Overview, Documents, Attendance, Requests; HR only: Probation, Activity. Documents: "Not requested" wording, National ID blurred until revealed (`IdImage` from Recruitment), PDF/image ≤ 5 MB stated, every remove/reset/delete confirmed. Attendance: deductions/bonuses this month, excuse hours, leave used; check-in counts only on your own profile (records live on each device). Probation: decision opens 7 days before the end; Extend asks for a new end date and keeps tracking; every decision is audit-logged (`probation_decided`).
- Equipment store moved to `lib/equipment-store.ts` (same key/event).
- **Document review (Phase 7 A4, approved):** an employee's upload ("Attach and submit", or "Upload a new file" after a rejection) goes to **Pending review** (`pending_review`), no longer straight to Received. Whoever has `hr_manage` (profile HR view) opens **Review**: the file (Open / Download), **Approve** (→ Received, `receivedBy` = reviewer) or **Reject…** with a required reason (5–300 characters, `rejectReasonError`) → **Rejected**; the employee sees the reason on the row and uploads again. Notifications: the employee gets "<doc> was not accepted" (with the reason) until they upload again and "<doc> approved" for 14 days; `hr_manage` gets "n documents to review". Audit: `document_approved` / `document_rejected` (category documents, reason in details). New fields `reviewedAt/By/ById`, `rejectedReason`; same storage key. Rules in `lib/document-review.ts` (tested); store `employeeUploadForReview` / `approveDocument` / `rejectDocument`. HR's own "Attach a file and mark received" is unchanged.

## My Requests (`/requests`, `components/requests/`) — Phase 6c

- PageHeader "My requests"; tabs Leave / Excuse / HR letter / History synced with `?tab=` (`lib/my-requests.ts`, tested; `vacation` is an alias of `leave`); Leave and Excuse follow `submit_leave` / `submit_excuse`. Attendance is not a tab (own page).
- Forms on FormField / DatePicker / Select; the submit row names what is still missing. Leave rules unchanged (2 days' notice, per-type limit, non-blocking balance warning). Excuse: month and reset date derived from today; an excuse longer than the hours left is refused (no silent truncation); half-hour units; the day must be a working day of this month (the hours are this month's; DatePicker limited to the month, days off and holidays refused — `excuseErrors(form, hours, { today, dayOff })`, Phase 6d). Letter: letter type (existing optional store field) now asked.
- History: type/status filters with counts, sortable table / cards, HR's note, details Sheet. Records are still matched by name for excuses/letters and by id for leave (store shapes unchanged).

## HR request rules (Phase 6d, Step A)

- **Withdraw (A1):** the employee withdraws their own **pending** leave, excuse or letter from My requests › History (details Sheet → "Withdraw request" → `ConfirmDialog`). New status `withdrawn` (label "Withdrawn", neutral pill, `withdrawnAt` stamp) in both stores; `withdrawExcuse` / `withdrawHR` refuse anything that is not the caller's own or no longer pending. Withdrawn requests have their own filter in HR › Approvals and History, never count in balances (`leaveDaysUsed`) or badges (pending only), and are audit-logged (`leave_withdrawn` / `excuse_withdrawn` / `letter_withdrawn`). Tested.
- **Emergency leave (A4):** the `Casual` leave type (store key unchanged) is shown as **Emergency (casual)** / "Emergency". It may start today or up to 3 days back (`earliestLeaveStart`, `EMERGENCY_BACKDATE_DAYS` in `lib/leave-rules.ts`), needs a reason ("say what happened") and still waits for HR approval; the request sheet notes when it was sent after the leave started. Annual leave keeps the 2 days' notice. Tested.
- **Working days (A5):** a leave's length counts working days: the weekly days off (incl. the Saturday rule) and holidays from HR › Office & Schedule are left out (`workingDaysIn`, `latestLeaveEnd` in `lib/leave-rules.ts`). The form shows "3 working days · range · not counted: …", the per-type limit and the balance use working days, a range of only days off is refused, and the request sheet shows "3 working days (5 calendar days)". `VacationRequest.days` now holds working days (`daysBasis: "working"`, `calendarDays`); existing records were recounted once with the current schedule (flag `opshub_leave_working_days_v1`, old figure kept in `calendarDays`). Tested.
- **Profile privacy (A2):** one helper, `lib/profile-access.ts` (`profileAccess`, `profileLevel`, `openableEmployees`, `employeeExport`, `isPeopleDataRole`; tested per role), used by `/profile` (`EmployeeProfile`), HR › Employees (rows + **Export CSV**), the command palette and breadcrumbs. Salary, national ID, ID images, HR documents, address and employee code are for roles with **`hr_manage`** (Phase 6e: CEO / Owner and Operations Admin by default; a role's name no longer decides). A **Sales Manager** opens only their team (same department, or `manager` = their name) and sees work information only: Overview with title, department, manager, email, phone, hiring date, probation; no Documents / Attendance / Requests tabs, no HR actions, no "← Employees" link, breadcrumb "Employee profile". Anyone else asking for another profile gets "You can't open this profile" (it used to fall back silently to their own). Own profile unchanged (salary only when HR shared it).
- **Announcements (A6):** only CEO / Owner, Operations Admin and HR roles (`isPeopleDataRole`) see "New announcement" and the pin button, and delete any post; any author deletes their own (`postedById`, set on new posts and holiday notices; older posts matched by name). Rules `canPostAnnouncements` / `canPinAnnouncements` / `canDeleteAnnouncement` in `lib/announcements-view.ts` (tested). Everyone else reads.
- **Approvals while deciding (A7):** the HR request sheet shows a "Before you decide" panel for waiting requests (`components/hr/approvals/decision-context.tsx`): leave balance in that year before and after approving, with a warning when it would overdraw (`leaveBalanceAround`), excuse hours left in the request's own month (`excuseHoursLeftIn`), and the person's other approved or waiting leave on the same days (`overlappingLeave`, `overlapSummary`). Overlapping leave carries an "Overlaps" chip in the queue; the employee is warned in the leave form (never blocked). **Bulk approve**: checkboxes on waiting rows/cards (only those the viewer may decide), "Select all", "Approve selected" → `BulkApproveDialog` (one optional note; each item has its own tick and flagged overlapping leave starts unticked, so it is approved only on purpose); each approval is stored and audit-logged as before. Declining stays one by one with a reason. Tested (pure rules).
- **Profile tab in the URL (A8):** `/profile?…&tab=documents|attendance|requests|probation|activity` (`parseProfileTab`, `profileTabQuery` in `lib/employee-profile.ts`, tested; `router.replace`, other params kept, Overview drops `tab`; a tab the viewer cannot see falls back to Overview). The "documents requested" notification opens `/profile?tab=documents`.
- **Owner by employee id (A3):** excuses, excuse balances and HR letters carry `employeeId` (new records always; `addExcuse` / `addLetter` require it; `excusesOf` / `excuseMinutesLeftFor` / `getRemainingExcuseHours` take `{ employeeId, employeeName }`; `getExcuseBalance` and `autoDeductDelay` were removed in Phase 6e). Existing records got it from a one-time migration (`lib/request-owner-migration.ts`, flag `opshub_request_owner_ids_v1`, run from `loadRequests` / `loadHRRequests`): matched by name, case and spacing ignored, only when exactly one employee has that name. Nothing is dropped; what could not be matched is listed under `opshub_request_owner_unmatched_v1` and shown in HR › Approvals. Readers use `isOwnRecord()` (id when present, legacy name otherwise). Tested.

## Meeting Approvals page (`components/approvals-workspace.tsx`)

- Dedicated sidebar page at `/approvals` — **meetings only** (outside meeting visit requests).
- Review queue with two filter rows: status (Waiting / Approved / Declined / All) and type (All types / Meetings / Reschedules / Cancellations), with counts (`filterApprovals`, `approvalCounts`, `kindCounts`). Waiting is soonest meeting first; Approved includes approved cancellations.
- One `ApprovalCard` per request (who, when, where, why); "All details" opens `ApprovalDetailsDialog`. `ApprovalActions` is shared: approving a meeting shows the check-in override (own preference / force meeting zone / force office); declining any request opens a Dialog that **requires a note**.
- The sidebar badge uses the same `MEETING_WAITING_STATUSES` set as the Waiting filter (tested).
- No leave, excuse, or HR letter requests — those are in HR Management > Approvals.

## Admin panel (`components/admin/`)

- Split in Phase 6a: `components/admin/admin-panel.tsx` composes one folder per tab (`zones/`, `locks/`, `roles/`, `users/`, `departments/`, `projects/`, `audit/`). Users' save routine is `components/admin/users/save-user.ts`.
- The HR-owned tabs live in `components/hr/` (`employees/`, `approvals/`, `holidays/`, `office-schedule/`) and are imported by `hr-workspace.tsx` (redesigned in Phase 6c).

- Page title **Settings** (`PageHeader`, no eyebrow or banner). Radix Tabs synced with `?tab=` (`lib/admin-tabs.ts`, tested; `router.replace`; unknown or hidden → `users`), a Select below 768 px. 9 tabs: Users, Roles (`?tab=permissions`), Departments, Audit Trail, Zones, Locks, Projects in Market, CRM Task Rules (`?tab=task-rules`), Company (`?tab=company`, `users_manage` only; Phase 8 A1). Zones and Locks › Attendance follow their permission switches. `?linkEmployee=` (Users) is dropped when switching to another tab.
- HR-related tabs (HR Profiles, Office & Schedule, Holidays, Announcements) removed — these live in the HR Management page (`/hr`).
- Redesign (Phase 6a): every tab is `Section` + primitives, a Skeleton while loading, `EmptyState`, `ConfirmDialog` for every delete, a table at ≥1024 px with cards below, 0 px sideways overflow at 390 px. Pure rules (all tested): `lib/user-admin.ts` (self / last CEO / Owner guards, filters, role options), `lib/role-matrix.ts` (permission groups, built-in roles, role names), `lib/attendance-bypass.ts`, `lib/project-submissions.ts`, `lib/audit-view.ts` (stats, tone, CSV via `lib/csv.ts`), `lib/crm-task-rules.ts`.
- **Users**: Toolbar (search, role, status), Edit + row menu (reset link, activate / deactivate, delete). Nobody deletes or deactivates themselves; the last active CEO / Owner cannot be deleted, deactivated or moved to another role. Delete says the whole employee record goes; activate / deactivate are audit-logged. Groups are set in the user form.
- **Roles**: roles × permissions grid grouped by area with "Applies to", sticky first column; below 768 px a role Select + list. The six built-in roles cannot be renamed or deleted; custom roles show a holder count (rename moves holders). Switches save with the `SaveBar`; adding / renaming / deleting a role saves only that change. Role and permission changes are audit-logged.
- **Zones**: preview only — the list resets on reload and the meeting forms use the default list (saving zones is available after the backend phase).
- **Locks**: Attendance lists every active employee from the live store (unlock map in `lib/office-location.ts` unchanged), each change audit-logged; Locked assessments unlock with feedback and an audit event.
- **Projects in Market**: search, salesperson, From/To; unit rows render through `UnitTableView`.

## Recruitment (`lib/job-applications-store.ts`, `components/recruitment/`)

### Code layout (Phase 6b)
- `components/job-applications-workspace.tsx` only re-exports `JobApplicationsWorkspace` from `components/recruitment/recruitment-workspace.tsx` (tabs Applications / Application links; `?application=<id>` is pushed when a detail opens and Back / browser back return to the list).
- List: `applications-view.tsx` (status chips with counts, Toolbar: search, status, job title, link, CV score, From/To, List/Board toggle), `applications-list.tsx` (Table ≥1024 px, cards below), `applications-board.tsx` (one column per status, scrolls inside its frame). Links: `links-tab.tsx` + `link-form-dialog.tsx`.
- Detail: `application-detail.tsx` (actions from `availableActions`, tabs Profile / Interviews / Exams / Comms / Notes with counts, unsaved-notes guard), `detail-header.tsx` (sticky from 640 px; contact chips with copy; primary actions + "More actions" menu with Delete; one "Actions" menu on phones), `tabs/` (profile, documents-panel with blurred ID images, interviews, exams, comms, notes), `dialogs/` (schedule interview / exam, complete + reschedule interview, exam score + proctoring settings, decision, onboard + onboard-success). Shared bits: `shared.tsx`, `ui.tsx` (Fact/FactGrid, Panel, Lightbox, Notice), `screening-stars.tsx`.
- Pure rules in `lib/recruitment.ts` (filters, counts, link state, interview/exam state, available actions, labels) and every candidate message in `lib/recruitment-messages.ts` (wording locked by `lib/recruitment.test.ts`). Every WhatsApp number goes through `toWhatsAppNumber`.
- The detail opens with **Next steps** (`nextSteps()`: overdue rounds, exams to score, upcoming rounds/exams, approval, unsigned contract). A candidate notice (reschedule / cancel / failed round → standard rejection message; interview notes never go to the candidate) stays in the detail until sent or dismissed. List filters and List/Board view live in the workspace, so Back keeps them. Scheduling refuses past slots (`isFutureSlot`, default tomorrow); Accept lists open items (`openItemsBeforeAccept`).
- A new interview round can be booked whenever none is pending and the application is not Rejected (or Accepted with interviews) — so a cancelled or not-attended round is never a dead end. After a passed round the invite uses the next-round message.
- List: a second chip next to the StatusPill when the next step is overdue or due today (`dueChip()`: "Round 2 overdue", "Exam today"); sortable columns (`sortApplications`, sort Select below 1024 px); the detail header has Previous / Next that follow the list's filters, sort and view (`navigationOrder`, `adjacentIn`; replaces the history entry; asks first when notes are unsaved). All tested.
- Screenshots: `npm run screenshots -- --phase 6 --pages recruitment` (synthetic data from `scripts/fixtures/recruitment-fixture.mjs`).

### Data model
- `ApplicationStatus`: `New → Under Review → Interview Scheduled → Interview Done → Second Interview → Exam Scheduled → Accepted → Rejected`
- `JobApplication`: personal info, professional info, CV, `status`, `interviews`, `exams`, `managerNotes`, `finalFeedback`, `approvalRequired`, `agreedSalary?`, `startDate?`, `screeningScore?` (1–5), `screeningDecision?` (`"pass"|"hold"|"reject"`), `contractSigned?/At?/By?`, `commLog?` (`CommLogEntry[]`), `linkedEmployeeId?`, `linkedEmployeeCode?`.
- `Interview`: `id`, `date`, `time`, `interviewerId/Name`, `round`, `feedback`, `result` (`"Pending"|"Passed"|"Failed"|"Not Attended"|""`), `rating?`, `recommendation?`, `completedAt?`, `cancelled?`, `cancelledAt/By?`, `rescheduledFrom?`.
- `Exam`: `id`, `token`, `title`, `instructions`, `questions`, `scheduledAt`, proctoring fields (`lockEnabled`, `allowedExits`, `violations`, `lockedAt`, `unlockedAt`).
- `CommLogEntry`: `id`, `type` (`"interview_invite"|"exam_link"|"acceptance"|"rejection"|"welcome"|"other"|"milestone"`), `label`, `sentAt`, `sentByName`.
- `ApplicationLink`: `token`, `jobTitle`, `createdById/Name`, `createdAt`, `expiresAt` (ISO or null — HR picks exact date), `maxSubmissions`, `active`.

### Key store functions
- `addInterview(appId, interview, byName?)` — schedules interview, logs milestone, sets status.
- `rescheduleInterview(appId, interviewId, newDate, newTime, byName?)` — updates date/time, records `rescheduledFrom`, logs milestone.
- `cancelInterview(appId, interviewId, byName?)` — marks `cancelled: true`, reverts status to Under Review, logs milestone.
- `recordNotAttended(appId, interviewId, byName?)` — sets result to `"Not Attended"`, logs milestone.
- `completeInterview(appId, interviewId, feedback, result, rating?, recommendation?, byName?)` — finalises interview, logs milestone.
- `acceptApplication(id, feedback, agreedSalary?, startDate?, byName?)` — sets Accepted, stores salary + start date, logs milestone.
- `rejectApplication(id, reason, byName?)` — sets Rejected, logs milestone.
- `reactivateApplication(id, byName?)` — moves Rejected → Under Review, logs milestone.
- `setScreeningScore(id, score, decision)` — stores 1–5 score and pass/hold/reject decision.
- `markContractSigned(id, byName?)` — sets `contractSigned: true`, logs milestone.
- All major state changes auto-log a `CommLogEntry` of type `"milestone"` inline.

### Application link behaviour
- HR creates links with an exact expiry date (date picker, not a dropdown of preset durations).
- State pill per link: Active / Expires soon (within 48 h) / Expired / Deactivated; submissions shown as `n / max`. Deactivate and Delete ask first (`ConfirmDialog`).
- Notifications fire for expired active links and links expiring within 2 days (management/HR roles only).

### CV shortlist score
- `ScreeningStars` (radiogroup, arrow keys) in the list table, the board (read-only) and the profile summary — rate without opening the application.
- 4–5 stars → Pass (green), 2–3 stars → Hold (amber), 1 star → Reject (red). Stored as `screeningScore` + `screeningDecision`.

### Interview flow
- **Schedule** → WA invite to candidate (includes office location from Admin panel).
- **Reschedule** → Dialog starting from the round's current date/time → WA notify banner.
- **Cancel** → ConfirmDialog → WA notify banner; application reverts to Under Review.
- **Not Attended** → ConfirmDialog, logs milestone, orange "Not attended" pill.
- **Complete** → Dialog: result (required, nothing preselected; Failed rejects the application), optional recommendation and rating, notes (required).
- A pending round whose time has passed shows "Overdue".

### Accept / Reject flow
- **Accept modal** captures start date (date picker) + agreed salary. Start date appears in the WA congrats message: *"📅 Your first day is Monday, 9 January…"*
- **Reject modal** captures the reason, which is sent to the candidate (the form says so and previews the message live). Both show a WhatsApp send button on the success screen; Accept also offers "Create employee profile".
- **Reactivate** button on Rejected applications moves them back to Under Review.

### Comms tab (per application)
- Contract signed card — amber "not yet signed" or green "signed on [date] by [name]". "Mark signed" button logs milestone.
- Welcome link card — resend WA welcome link for onboarded candidates.
- All milestones and WA sends appear as a chronological comm log.

### Onboarding to employee
- `OnboardEmployeeDialog` has no default role or department (both required, chosen on purpose); it pre-fills `joined` from `app.startDate` (falls back to today) and `probationEndDate` as start date + 3 months.
- After `addEmployee()` is called: `setLinkedEmployee()` links the application, `prefillDocsFromApplication()` seeds HR documents from the application's ID/photo/CV attachments.

### Public pages
- `/apply/[token]` — multi-step application form. Success screen shows reference number + "Track your application" button.
- `/apply/status` — candidate enters reference number or email to see status (5-step progress bar, friendly descriptions, no internal notes exposed).
- `/exam/[token]` — candidate exam page with proctoring, fullscreen lock, violation tracking.
- Phase 7 Step B layout and rules: see *Public and sign-in pages* below.

## Public and sign-in pages (Phase 7 Step B)

- `app/(public)/` (route group, URLs unchanged) holds login, forgot-password, change-password, welcome/[token], apply/[token], apply/status, exam/[token]; its layout is `PublicFrame` (`components/public/public-frame.tsx`: B mark + `PRODUCT_NAME`, centered `main#main-content`, footer with `SupportContact` + privacy note, follows `prefers-color-scheme`). `/tracking/[id]` stays outside the group (full-screen map) and uses `PublicHeader`.
- Shared pieces in `components/public/public-ui.tsx`: `PublicCard` (holds the h1), `StatePanel` (info/success/warning/neutral), `Steps` ("Step n of N"), `PasswordInput` (Show/Hide, `aria-pressed`), `PasswordChecklist` (live, from `passwordChecklist()` in `lib/password-policy.ts`, incl. "Both entries match"), `FormAlert`, `Spinner`, `PUBLIC_INPUT` (16 px on phones). `FormField` now gives its error `id="<htmlFor>-error"` and help `id="<htmlFor>-help"` for `aria-describedby`.
- **Phase 8 A5 leftovers:** job From / To are a Month + Year Select pair (`MonthYear`, `monthValue`, `workYears`; no browser month input) and a job may not end before it starts (`workDatesInOrder`); the password checklist ticks nothing before input and "Not common" only from 8 characters; `Input`, `Textarea` and `SelectTrigger` show a `danger-500` border when `aria-invalid` (≥ 3:1, tested); the apply error summary lists each error as a link that focuses its field; the date-of-birth selects carry the error; support copy appears once (footer), card lines say only what to do; public header / footer sit on the page colour and wells inside cards use the new `surface-inset` token (`--surface-inset`, brand-25 light / #172033 dark).
- Support contact: **server-stored** (Phase 8 A1, see *Server-stored settings*). `useSupportContact()` / `SupportContact` (footer line) / `HRContactLinks` (appended to every "contact HR" line: status, apply success / invalid link, welcome, exam, forgot password, signed-out notice) in `components/public/support-contact.tsx`. Nothing configured → no contact line at all (no fallback sentence). Never hard-code a contact.
- Sign-in / forgot / change password: security rules unchanged (hash only, neutral `SIGN_IN_FAILED_MESSAGE`, `mustChangePassword`, inactive blocked); named field errors, loading state, focus to the first error.
- Welcome link (`lib/welcome-link.ts`): stages Verify identity → Your login details → Set your password; states invalid / **used** / expired (7 days) / locked, each with a contact-HR message. **A used link no longer works** (before it still opened). The name shows only after verification.
- Apply (`lib/apply-form.ts`, `components/public/apply/`): five steps About you / Experience / Education / Documents / Review with per-step validation (`validateApplyStep`), error summary + focus, uploads with previews and limits (photo 2 MB, files 5 MB), Edit links on Review, success with reference + "Track your application". Behaviour changes: gender has no default (required); military status only for Male; birth date as day / month / year; a fresh graduate (`experience "0"`) may add no job; a started job must be complete. **Grade / GPA and hobbies are optional** (Phase 8 A2, `OPTIONAL_APPLY_FIELDS`; labels say "(optional)", Review shows "Not given"). **Drafts (Phase 8 A4):** typed fields and the current step are kept on the device per link (`opshub_apply_draft:<token>`, `lib/apply-draft.ts`, tested) for 7 days after the last change, restored on reopen, cleared on submit and by "Start over" (ConfirmDialog). Uploads are never stored; after a restore an info alert names what to attach again. The page says "Your progress is saved on this device until … Photos and files are not saved."
- Status (`lib/application-status.ts`): `findApplication` by reference or email returns only name, job, reference, date, status; `CANDIDATE_STATUS` wording; 5-step vertical tracker.
- Exam: `ExamVerify` → `ExamRules` (summary, three rule groups, Important notice, required acknowledgement) → `ExamQuestions` (sticky status bar with warnings left + save state, progress, question navigator, one question at a time, Submit asks first and lists unanswered via `lib/exam-view.ts`). Proctoring, fullscreen, violations and lock logic are unchanged. **Time limit (Phase 8 A3):** HR may set whole minutes (5–240, empty = none; `parseTimeLimit`) in Schedule exam (`Exam.timeLimitMinutes`; the Exams tab shows "Time limit: 45 min" / "No time limit"). The clock runs from Start (`candidateStartedAt`, `examDeadline` / `secondsLeft` in `lib/exam-view.ts`, tested in `exam-time.test.ts`); the rules screen states it; the status bar shows a countdown that turns amber with a one-time alert at 5 minutes; at zero `submitExamOnTimeout` sends the answers so far (`timedOutAt`), also when the page is reopened after the time ran out; end state "Time's up: your exam was sent". **Paused while locked** (decision 2026-12-15): `secondsLeft` freezes at `lockedAt`; `unlockExam` adds the locked time to `Exam.pausedMs` (`pausedMsAfterUnlock`), so the candidate resumes with exactly the time left at the lock; the locked screen and HR's Exams tab say "Timer paused while locked" (`examTimerPaused`; tested in `exam-pause.test.ts`; fixture `exam_fixture_lockedtimed`).
- Tracking (`lib/tracking-view.ts`): **needs a signed-in viewer** who can open Team Pipeline, has `approve_outside_meeting`, or owns the visit (`canViewTracking`); otherwise "Sign in" / "You can't view this". States: Sharing location (reading ≤ 90 s), Not updating, No reading yet (no map), Not started, Ended; copy says a reading never proves presence. Map colours come from CSS variables (no hex).
- Screenshots: `npm run screenshots -- --phase 7 --pages public` (fixture `scripts/fixtures/public-fixture.mjs`; before captures in `docs/screenshots/phase-7/public-before/`). Rules tested in `lib/public-pages.test.ts`.

## Phase 8 B1/B2 (accessibility and critique fixes)

- Semantic colours define only 50 / 500 / 700. Classes such as `success-100`, `danger-900`, `danger-950/40` or `info-500/10` generate nothing; they were mapped to their palette family (success → green, warning → amber, danger → rose, info → blue). Use those palette shades for any other step.
- Triggers whose visible text differs from an `aria-label` fail label-in-name: name them from their content (sr-only additions, `aria-hidden` on decorative initials / shortcuts), as in the top-bar Search and the account menu.
- Filter tabs that only filter one list point `aria-controls` at a real `<section id>` wrapping the results (Supplies, Announcements, Holidays).
- Notifications page: PageHeader, real links, sr-only "Unread:". Deals: Details per row / card, `SortableHead`, plain button copy, Skeleton. Settings: group ticks save with the form, one intro layer, "Not seen on this device", no "backend phase" wording. Combobox trigger is a button with `aria-haspopup="listbox"`.
- Left on purpose: Finance calendar day names richer than the visible number.
- **Home accessibility exception (2026-12-15, `docs/RULES.md` rule 1):** Home's grey text uses `text-muted`, its call / WhatsApp links are named, and the Broker view fits 390 px. Nothing else on Home may change. Screenshots: `HOME_SHOT=before|after npm run screenshots -- --phase 8 --pages home`.
- Release notes: `docs/RELEASE.md`.

## Current status

- All builds pass (typecheck 0 errors, lint 0 errors — warnings remain, mostly `react-hooks/exhaustive-deps` and `no-img-element`; Vitest suite green; production build clean).
- Local Docker UI verified on `http://localhost:3000`.
- Shared utility layer in place (`lib/format.ts`, `components/ui/wa-icon.tsx`).
- Identity comes from the session; the switcher is demo-mode only (CEO / Owner). All components read from `useIdentity()`.
- Phase 2 cleanup: legacy `page-kit.tsx` / `crm-workspace.tsx` removed (old URLs redirect); duplicate date/time/initials/id helpers merged into `lib/format.ts` / `lib/ids.ts`; Team Performance and Finance read the live employee store; no browser dialogs; no explicit `any`.
- Lead Ask system fully implemented: popup, responses panel, app-shell banner, inline assign/reassign modals.
- No duplicate tabs across pages: HR Management owns employees/schedule/holidays/announcements/approvals(leave/excuse/letter); Admin panel owns zones/locks/roles/users/departments/projects; Approvals page owns meeting approvals only.
- Phase 6 closed (2026-12-12): checklist, scores, rule changes, open items and per-role tests in `docs/PHASE-6.md`.
- Office Supplies page fully functional with table view, dropdown status, inline cost input, role-based permissions.
- Finance dashboard split into tabbed Employees Attendance + Office Supplies Expenses views.
- HR Approvals has inline Approve/Decline and clickable detail popups — no modal needed.
- Recruitment pipeline fully implemented: application links → online form → CV scoring → exam → multi-round interviews (schedule/reschedule/cancel/not-attended) → accept/reject with WA → contract signing → onboard to employee with probation auto-fill.

## Pending / next steps

Phase 5b (Sales surfaces) is closed: checklist, behaviour changes, per-role manual tests and open items in `docs/PHASE-5B.md`.


1. **CRM Performance** — verify assessment count reflects new multi-submission model.
2. **History workspace** — old submissions with legacy field names gracefully show only filled fields (confirmed by filter `([, v]) => v`).
3. **Live location — mobile integration** — `postLiveLocation` / `fetchLiveLocation` are wired for the web demo; the mobile app will use the same API endpoints unchanged.
4. **Static employee lists** — Home dashboard (frozen; only with approval) and the Leads assign/rotation pickers still read the static `mock-data` employee list.
5. **Backend phase** — Ads post-date server verification, real auth, RBAC, persistent storage. Live-location relay: swap in-memory store for Redis (already in Compose).
6. **Recruitment — remaining gaps**: exam result WA to candidate after grading; pre-onboarding HR checklist (laptop/access card/email/desk) in Comms tab; Day 1 orientation task list for the new hire.
7. ~~**Broker "Submit deal"**~~ — **CLOSED.** Built in Phase 5a (`e27be4f` submit + approve/return flow, `3b87581` post-review fixes): Broker submits without commissions → "Pending approval" deal → Sales Manager completes the split and approves.
8. **Known issues** — (Docker build args: fixed in Phase 8 B3.) Every delete on a redesigned page asks first through `ConfirmDialog` (Phase 6c closed the holiday remove and the profile attachment remove).

## Installed project skills

- `impeccable`: UI design, critique, polish, and audit workflow
- `grill-me` and `grilling`: structured planning and pressure-testing workflow
