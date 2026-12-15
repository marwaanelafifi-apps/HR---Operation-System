# B Investment OpsHub: redesign release notes

Release of the UI redesign (Phases 2 to 8), closed 2026-12-14 on branch `phase-8-final`; final decisions (settings key, exam timer pause, Home accessibility) added 2026-12-15.
OpsHub is still a **prototype**: every screen works, but data lives in each person's browser (see *Prototype limits*). This document is for the people who approve the release, the managers who brief their teams, and the developers who build the backend phase.

---

## 1. What the redesign delivered

| Phase | Scope | Result |
|---|---|---|
| 2 | Clean-up | Old screens removed (old URLs redirect), one date/number/initials helper set, no browser pop-ups, live employee list in Team Performance and Finance |
| 3–4 | Design system and app shell | Token-based colours (no hard-coded hex), light + dark mode, Radix primitives (`components/ui/`), sidebar by area, command palette (Ctrl/Cmd+K), mobile bottom nav, AA contrast locked by tests |
| 5a | Sales | Leads, Deals (Broker submits, Sales Manager approves), Lead Ask, identity switcher limited to demo mode |
| 5b | Sales surfaces | Team Pipeline, Client Requests, Sales Targets, Meetings, Meeting Approvals |
| 6a–6b | Settings, Recruitment | Settings split per tab; full hiring pipeline redesign (list / board, next steps, previous / next) |
| 6c | HR, Profile, My Requests | One HR page with Approvals queue, profile tabs, request history |
| 6d | Attendance, Finance, HR rules | Honest location states, month calendar, withdraw, emergency leave, working-day leave, profile privacy |
| 6e | Payroll rules, Supplies, Chats | Excuse / deduction engine, month end, payroll close, salaries; Supplies and Chats rebuilt |
| 7 | Public pages, sign-in, open decisions | Apply, status, exam, welcome link, tracking; supply withdraw and costs, chat group rights, document review, `users_manage` permission |
| 8 | Final phase | Server-stored support contact, optional GPA / hobbies, exam time limit, apply drafts, Phase 7 leftovers, typed Arabic shown correctly, accessibility pass, Docker build args |

### Critique scores (Nielsen's 10 heuristics, 0–4 each, max 40)

Repeat scores of an unchanged page vary by about ±1.

| Page | First score | Final score |
|---|---|---|
| Attendance | 21 | 34 |
| Finance | 16 | 32 |
| Client Requests | 19 | 30 |
| Recruitment | 17 | 29 |
| Office Supplies | 16 | 29 |
| Employee Profile | 18 | 29 |
| HR | 19 | 28 |
| My Requests | 20 | 28–29 |
| Public pages (apply, status, exam, welcome, sign-in) | 19 | 28 |
| Team Pipeline (Deals tab re-scored in Phase 8) | 20 | 28 → **31** |
| Settings | 17 | 26 → 28 at the Phase 8 baseline → **30** |
| Chats | 17 | 27 → 28 at the Phase 8 baseline → **30** |

Phase 8 B2: none of the pages scored under 28 at the start of Phase 8, so the three lowest (Settings, Chats, Team Pipeline) were improved and re-scored. Remaining top issues, not fixed:
- Settings › Users: "Last seen" is empty for everyone on a new device (it can only be known with a server); role / status filters are native selects and the table does not sort.
- Chats: on touch screens every bubble shows its "…" menu; at 390 px the composer's four icon buttons leave a narrow text box.
- Deals: on phones the first deal starts about two screens down; the four stat cards use four border colours; at 1440 px the table wraps money and dates.

The Home dashboard was frozen throughout and was not redesigned (one accessibility-only exception on 2026-12-15, see below).

### Phase 8 accessibility pass (B1)

Checked on every signed-in page (CEO / Owner and Broker) and every public page, light and dark: axe WCAG 2.1 A/AA, one h1 per page, visible focus on the first 30 Tab stops, no animation with reduced motion, no sideways scroll at 390 px (`npm run screenshots -- --phase 8 --pages a11y`, report in `docs/screenshots/phase-8/a11y-report.json`).

Result: every page has exactly one h1, focus is visible on every stop, nothing animates with reduced motion, and no page scrolls sideways at 390 px. axe is clean everywhere except:
- ~~**Home**: low-contrast small grey text, WhatsApp / phone icon links without a name, 106 px sideways scroll for Brokers at 390 px.~~ **Fixed 2026-12-15** under an approved accessibility-only exception to the Home freeze (recorded in `docs/RULES.md` rule 1): grey text uses the AA `text-muted` token, the 18 call / WhatsApp links are named ("Call <client>", "WhatsApp <client> (opens in a new tab)"), and the Broker view fits 390 px (0 px sideways scroll; the call / WhatsApp buttons and "See all" links that were off-screen now show). Re-audit: axe clean in light and dark for CEO / Owner and Broker, focus visible on all 30 stops. No content, widgets, data, order or logic changed. Before / after screenshots: `docs/screenshots/phase-8/*-p8-home-{ceo,broker}-{before,after}-*.png`.
- **Finance › calendar days**: each day button is named "Tue, Dec 1: No record" while it shows only "1". The name is deliberately richer than the visible number; axe flags it as label-in-name. Kept.

---

## 2. Business rules in force

### Attendance, excuses, deductions and payroll (approved 2026-12-12)
1. **Excuse allowance:** 4 hours (240 min) per calendar month, reset on the 1st, no carry-over, counted in exact minutes. Withdrawn or declined excuses return their time. No request may exceed the time left.
2. **Excuses of 30 minutes or less** are approved automatically.
3. **Planned excuse:** at least one day ahead, on a working day, at least 15 minutes, with a reason; HR approves.
4. **Late check-in / early check-out:** the person chooses the same day: use exactly the uncovered minutes from the allowance, accept the deduction, or decide later (until the end of that day, then the deduction applies).
5. **Coverage:** an excuse cancels only the minutes where it overlaps the late or early window. Pending minutes are not deducted while HR decides.
6. **Deduction table** (HR › Office & Schedule): 15 min → ¼ day, 30 min → ½ day, more than 30 → 1 day.
7. **Early leave** is deducted by the same table from 2026-12-12; a field check-out (meeting closed) is not early leave. Late and early on one day add up, no cap.
8. **Month end** (Finance): unused excuse time cancels late / early deductions oldest first; preview, apply, undo until close; employee notified.
9. **Payroll close** (Finance, CEO / Owner) locks the month; only CEO / Owner reopens.
10. **Salaries:** HR edits them in the profile (audit-logged); Finance reads them.
11. **Absences** count only past working days; a month with no check-in on this device shows "No record", never invented absences.

### Leave and HR requests
- Annual leave needs 2 days' notice; **Emergency (casual)** leave may start today or up to 3 days back, with a reason, and still needs HR approval.
- Leave counts **working days** (weekly days off and holidays are left out).
- Employees may **withdraw** their own pending leave, excuse or letter.
- Declining any request requires a reason. Bulk approve exists; overlapping leave is never approved by accident.

### Meetings
- Outside meetings may be booked from today on; Start opens 60 minutes before.
- Live location is shown honestly (live / stale / unavailable / no consent) and never claims presence.
- Quick CRM meeting log is blocked after office hours.

### Sales
- Lead visibility: CEO / Owner and Sales Manager see all; Operations Admin sees all, read-only; Marketeers see their own submissions; Brokers see leads assigned to them; Finance has no Leads.
- An urgent assignment blocks a Broker from other leads until they open it.
- Deals: Broker submits without commissions; Sales Manager completes the split and approves. Commission figures are hidden from Operations Admin; Brokers and Marketeers see only their own line.
- Sales targets: 200M EGP per year, 50M per quarter, about 16.67M per month; Cancelled and Pending approval deals never count.

### Recruitment and public pages
- Application links expire on the exact date HR picks.
- **GPA and hobbies are optional** (Phase 8).
- **Apply drafts** are kept on the candidate's device for 7 days; uploads are never kept and must be attached again (Phase 8).
- **Exam time limit** (optional, 5–240 minutes, set by HR): countdown from Start, warning at 5 minutes, answers so far sent automatically at zero (Phase 8).
- **Exam timer paused while locked** (decision 2026-12-15, replaces "an unlock does not add time"): when an exam locks, its clock stops. After a manager unlocks it, the candidate continues with exactly the time they had left at the moment of locking, however long it stayed locked; a second lock pauses again. The locked screen says "Timer paused while locked" with the time left, and HR sees the same on the Exams tab. Stored as the exam's locked time (`pausedMs`, added at unlock); tested in `lib/exam-pause.test.ts`.
- A welcome link works once and expires after 7 days.
- The support WhatsApp number and email are set in **Settings › Company** and saved on the server; if nothing is set, no contact line is shown (Phase 8).

### Office supplies and chats
- A requester may withdraw a request while it is New. Marking Done requires a cost (0 = from stock). Cost changes are audit-logged.
- Chat groups: only the creator or CEO / Owner edits or deletes; other members may leave.

### Sign-in and permissions
- Passwords are stored only as PBKDF2 hashes. First sign-in requires a password change. Inactive employees cannot sign in, and are signed out within 30 seconds.
- Every page follows the role's permission switches in Settings › Roles; unknown pages are denied.
- `users_manage` (CEO / Owner, Operations Admin) manages sign-ins and the company contact.

### Language
- The interface is **English only** (no translation, no Arabic layout). Text people type in Arabic (names, notes, chat, addresses) displays correctly.

---

## 3. Who must be told what

| Audience | What to tell them |
|---|---|
| **All employees** | Data is kept in the browser of the device they use: use one device and one browser until the backend phase. Excuses: 4 h a month, book at least a day ahead; late arrivals ask for a decision the same day. Leave counts working days. Pending requests can be withdrawn. |
| **HR** | Approvals queue in HR; declining needs a reason. Uploaded documents now need review (approve / reject with reason). Salaries are edited in the profile. Exams can have a time limit; the timer is paused while an exam is locked, so after an unlock the candidate gets back exactly the time they had left. Office & Schedule holds the deduction table. |
| **Finance** | Month end and payroll close live in Finance; close locks the month, only CEO / Owner reopens. Check-ins are per device, so "No record" means "not on this device", not "absent". |
| **Sales Managers** | Deals from Brokers arrive as Pending approval; complete the commission split. Sales Managers no longer create sign-ins (`users_manage`). They see only their own team's profiles. |
| **Brokers / Marketeers** | Urgent leads must be opened first. Deals show only your own commission line. |
| **CEO / Owner, Operations Admin** | Set the support contact in Settings › Company (needs the server settings key, see below). Only you can reopen a closed payroll month (CEO / Owner). |
| **IT / whoever runs the server** | Set `OPSHUB_SETTINGS_KEY` to a long random key (see *Settings key* in section 4) and give it only to the people who save Settings › Company; keep the `opshub_data` volume; rebuild the image when a `NEXT_PUBLIC_*` value changes. |
| **Candidates** (via HR) | Their application progress is saved on their own device for 7 days; files must be attached again. Timed exams send answers automatically when the time runs out; if an exam locks, its timer stops until HR reopens it. |

---

## 4. Known prototype limits

- **Browser storage:** everything except the support contact lives in `localStorage` of one browser. Nothing is shared between devices or people; clearing the browser loses it. Approvals, chats and leads only "reach" another person when they use the same browser profile.
- **Sign-in is client-side:** the server cannot verify who is signed in. Route rules, permissions and redaction run in the browser and can be bypassed by a technical user.
- **Settings › Company** is written by the server, but because the server cannot verify the user, writes are protected by a shared settings key (`OPSHUB_SETTINGS_KEY`), not by the signed-in role.
- **Settings key: a temporary measure** (accepted 2026-12-15 until the backend phase, then retired for a server sign-in check of `users_manage`). Rules the server enforces (`lib/server/settings-file.ts`, tested in `lib/company-settings.test.ts`):
  - **Server-only.** It is read at run time by the settings route and never sent to the browser. It must never be a `NEXT_PUBLIC_` variable (those are built into the page code everyone downloads); if a `NEXT_PUBLIC_…SETTINGS_KEY` is set, saving turns off. It is not a Docker build arg; a container restart applies a change.
  - **Long and random.** At least 32 characters, at least 10 different characters, no placeholder words (`change-me`, `password`, `example` …). Otherwise saving stays off and the server log says why (never the key itself). Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.
  - **Listed without a value** in `.env.example`. Never commit a real key. Anyone holding it can change the public support contact, so share it only with the people who save Settings › Company, and replace it if it leaks or one of them leaves.
- **Links** (apply, exam, welcome, reset) only open on the device that created them, except where the candidate's own device holds the data. WhatsApp messages are opened for a person to send; nothing is sent automatically.
- **Location:** read once per tap, never tracked; the live-location relay keeps readings in server memory only (lost on restart).
- **Zones** are preview only; ads post dates are not verified; there are no e-mail or push notifications.
- **Home dashboard** is frozen and still reads the static demo employee list; its accessibility issues were fixed on 2026-12-15 (see section 1).
- **Storage size:** browsers allow about 5 MB; attachments fill it quickly (chat shows "Not sent: storage full").

---

## 5. Recommended backend-phase plan

1. **Foundation:** PostgreSQL (PostGIS already in Compose) behind the NestJS API; one schema per area (people, attendance, requests, payroll, CRM, recruitment, supplies, chat, audit). Migrate the browser store shapes as-is first; they are typed in `lib/*-store.ts`.
2. **Real authentication and RBAC:** server sessions (HTTP-only cookies), the PBKDF2 hashes moved to Argon2id on first sign-in, and the existing rules (`lib/access.ts`, `lib/permissions-store.ts`, `lib/profile-access.ts`, `lib/deals-access.ts`) enforced on the server. Retire the demo identity switcher and the settings key.
3. **Move the pure rules to the server:** the tested modules (`lib/excuse-payroll.ts`, `lib/payroll-store.ts`, `lib/leave-rules.ts`, `lib/recruitment.ts`, `lib/exam-view.ts` …) are framework-free and can run unchanged in the API, so screens and server agree.
4. **Settings:** `settings` table (key, JSON value, updated_by, updated_at) behind the same `GET/POST /api/settings/company` contract; POST checks `users_manage`.
5. **Files:** object storage for CVs, ID images, documents, receipts and chat attachments (removes the 5 MB limit).
6. **Links and notifications:** apply / exam / welcome / reset links resolved by the server; real notifications (in-app, then WhatsApp Business API or e-mail) for approvals, decisions, documents and payroll.
7. **Live location:** move the relay to Redis (already in Compose), keep the 90-second stale rule.
8. **Data import:** one-time import from each user's browser (export button) for records worth keeping; otherwise start clean with the seed rules.
9. **Then:** ads post-date verification, server-side audit trail, backups, and the Home dashboard redesign (needs approval).
