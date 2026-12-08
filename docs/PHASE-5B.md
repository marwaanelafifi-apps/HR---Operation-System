# Phase 5b — Sales surfaces: close-out

Branch `phase-5b-sales`. Plan and rules: [AUDIT.md](AUDIT.md) §10, [RULES.md](RULES.md), [SHELL.md](SHELL.md).
Gates at the last commit: typecheck 0 errors · lint 0 errors, 27 warnings (none in a file changed this session) · Vitest 23 files / 358 tests green · `next build` clean · screenshots: sideways overflow 0 px on every captured page.

## 1. Checklist

Every item below is done. Nothing in Phase 5b's scope was deferred without being listed in §4.

| Item | Page / scope | Status | Commits |
|---|---|---|---|
| **B1** | CRM Daily Tasks (`/crm/tasks`): split 1,986-line file, redesign, review fixes | Done | `b0d7943`, `44a978c` |
| **B2** | Client Requests (`/crm/requests`): toolbar, sortable table, cards, detail Sheet, form on primitives | Done | `e524a4f` (token pass), `e0b3951` (redesign) |
| **B3** | Meetings (`/meetings`) + Meeting Approvals (`/approvals`) | Done | `2a3d731` (token pass), `497d0ae` (split), `9487a2d` (redesign), `a156706` (screenshots) |
| **B4** | Team Performance (`/crm/performance`) | Done | `586893f` (token pass), `50d3e2e` (split), `08cb6e6` (redesign), `d2e7e21` + `4e2b1b5` (mobile fixes, helper tests; same change committed twice), `3d83f08` (screenshots) |
| **B5** | Team Pipeline (`/client-lifecycle`) | Done | `fa2a45b` (token pass), `e476b00` (split), `3924cdd` (redesign), `e83fd1e`, `645eacf` (screenshot fixes) |
| **B6** | Sales Targets (`/sales-target`) | Done | `a5b8d86` (token pass), `0aa262b` (redesign) |
| **DatePicker** | `components/ui/date-picker.tsx` rebuild (tokens, Radix Popover, keyboard grid) | Done | `8f3098e`, Esc fix in `e83fd1e` |
| Screenshots | One script, `--phase 5b --pages perf,meetings,approvals,lifecycle,targets,requests` | Done | `fa950b8`, `3d83f08`, `a156706`, `d9aa2bc`, `e0b3951` |
| **Follow-up 1** | Request ids from `uid()`; one-time repair of colliding ids; id+index keys removed; tests | Done | `845df3d` |
| **Follow-up 2** | Deals desktop "Del" → ConfirmDialog; audit of every delete | Done | `fcf7a98` |
| **Follow-up 3** | Impeccable critique re-run, Team Pipeline + Sales Targets | Done: **20/40 → 28/40** | snapshot `.impeccable/critique/2026-12-08T21-30-00Z__app-app-client-lifecycle-page-tsx.md` (local, git-ignored) |
| Close-out | This document, CLAUDE.md updates | Done | this commit |

Critique snapshots (git-ignored, local): B2 before 19/40 → after 30/40 (`.impeccable/critique/2026-12-08T21-35-00Z__components-crm-requests-workspace-tsx.md`). The impeccable skill file is not installed in this environment; the rubric (10 heuristics × 0–4) and format of the earlier snapshot were applied by hand so the scores compare.

## 2. Behaviour changes in Phase 5b

Everything a user can notice. Visual-only changes (tokens, primitives, spacing) are not listed.

**Daily Tasks (B1)**
1. `/crm/history` redirects to `/crm/tasks?tab=history`; Task History left the sidebar. The page reads `?tab=`.
2. The Projects in Market form shows its 19 fields in 6 labelled sections (fields, order, voice input unchanged).
3. Task list is a 2-column card grid with Done / To do status per task.
4. History tab gained a date-range filter (Today / Last 7 days / Last 30 days / All time).
5. Leads sort fix (`lib/leads-filters.ts`): ascending sorts now put the smaller value first (two comparators were reversed).

**Client Requests (B2)**
6. Managers (CEO / Owner, Sales Manager — the roles that can open Team Pipeline) can pick a salesperson or "All salespeople" on `/crm/requests`; the default stays **My requests**. Brokers and Marketeers still see only their own.
7. Each request shows its day's target result: **On target / In progress / Missed target** (per person per day, target = `requestsTarget`). Filterable and sortable.
8. Search (client, phone digits, salesperson, source, budget, feedback), From/To date range, sortable columns, sort select on phones.
9. Request details open in a side Sheet (was an inline expander); the same Sheet is used in Team Pipeline › Requests (was a Dialog).
10. The "#1, #2" numbering of today's requests is gone (the target status replaces it).
11. New request form: the button is always enabled; submitting with gaps names each missing field (was a silently disabled button). All five fields stay required. Success copy says "Demo only: saved in this browser."
12. WhatsApp from a request card goes through `toWhatsAppNumber` (local numbers get `20`); it used to open `wa.me/010…`, a wrong number.
13. The all-time requests tile is hidden below 640 px.

**Meetings and Approvals (B3)**
14. Agenda grouped by day (Today, Tomorrow, dates) with Upcoming / Waiting / All filters; Waiting includes reschedule and cancellation requests.
15. Live location shown as consent / live (≤ 90 s) / stale / unavailable with the reading's age; never claims presence.
16. Reschedule and cancel open Dialogs (no longer expand inside table cells).
17. Outside meeting form: zone is now required; all errors shown at once; first invalid field focused. Today stays the earliest date.
18. "Start" opens 60 minutes before the meeting, and the form's notice now says 60 (it said 30).
19. Approvals: status + type filters with counts; declining any request requires a note; approve/decline are audit-logged. Sidebar badge and Waiting filter count the same statuses.

**Team Performance (B4)**
20. Leaderboard (all employees) has sortable columns.
21. Phones get a compact month calendar instead of a sideways-scrolling one.
22. Deleting a bonus/deduction or an extra task now asks for confirmation (follow-up 2).

**Team Pipeline (B5)**
23. Page title is "Team Pipeline" (was "Client Lifecycle"); the tab is kept in `?tab=` (Back, refresh and shared links keep it); unknown `?tab=` → Requests.
24. Below 768 px the tabs are a Select.
25. Meetings tab uses the same status labels as My meetings and opens the shared read-only DetailsDialog (no close flow from a manager's view).
26. Deals switch to cards below 1024 px (was 640 px), also on `/deals`.
27. Requests tab: sortable columns and the Daily target status column (from B2).

**Sales Targets (B6)**
28. Team total with remaining (or "+X above"); salespeople ranked by % of target; nobody ranked until they have volume.
29. % is no longer capped at 100 (bar still stops at full). "Top performer" and "Avg. per person" tiles removed (the ranking replaces them).
30. EmptyState when no deal counts in the period; the screen states which deals count.

**DatePicker (all forms)**
31. Keyboard: arrows, Home/End, PageUp/PageDown (Shift = year), Enter/Space picks; Esc closes only the calendar and returns focus. Today button disabled outside min/max.

**Follow-ups**
32. Visit and excuse ids come from `uid()`. On first load each browser runs a one-time repair (`opshub_request_ids_migrated_v1`): duplicates after the first get a new id; attendance `meetingId` stamps are repointed (matched by day, zone, project); renamed notifications stay read. Records are renamed, never dropped. Note: decisions taken before the repair on records that shared an id were applied to all of them at the time (that is the bug being fixed); the repair cannot tell which one was meant, so those statuses stay as stored.
33. Deals: deleting from the desktop table and from cards asks for confirmation in one ConfirmDialog (cards used an inline confirm).
34. Leads: deleting your own timeline note asks for confirmation.
35. Toolbar search/selects use 16 px text below 640 px (no iOS zoom) and have accessible names.

## 3. Manual test checklist per role

Sign in with the demo account for each role (shared demo password out of band). Check each at 1440 px and at 390 px, light and dark.

### CEO / Owner (`karim-mansour`)
- [ ] `/crm/requests`: default shows My requests; Salesperson → All salespeople shows the team and a "Salesperson" column; Clear filters returns to My requests.
- [ ] Search "2000013" finds the request by phone; From/To narrows by date; status "Missed target" filters; header clicks sort (Budget: unreadable budgets last).
- [ ] Details opens the Sheet; Esc closes it; WhatsApp link starts `wa.me/20…`.
- [ ] `/client-lifecycle`: each tab sets `?tab=`; Back returns to the previous tab; `?tab=nope` shows Requests.
- [ ] Deals tab: Del (desktop) and the bin (cards) open "Delete this deal?"; Cancel keeps it; Delete removes it.
- [ ] `/sales-target`: Year view, Next year shows the empty state; percentages above 100 show as such.
- [ ] `/approvals`: decline needs a note; approve a meeting with "force office".
- [ ] Demo mode only: identity switcher works; switching resets Client Requests to the new person's own list.

### Sales Manager (`omar-nasser`)
- [ ] Everything in the CEO list except the identity switcher.
- [ ] `/crm/performance`: deleting a bonus/deduction and an extra task asks first; the deduction of a deleted extra task disappears from Attendance/Finance.
- [ ] `/meetings`: New meeting form rejects a past date and a missing zone, reports all errors at once.
- [ ] Leads: deleting your own note asks first.

### Broker (`ahmed-khalil`)
- [ ] `/crm/requests`: only own requests; no Salesperson filter; today tile shows "1 / 3, In progress".
- [ ] New request: Log request with empty fields names each field; filling them logs the request and today's count rises.
- [ ] Below 1024 px: cards grouped by day with "n / 3"; sort select works; no sideways scroll.
- [ ] `/meetings`: Start appears 60 minutes before an approved meeting; live location chip shows consent/live/stale honestly.
- [ ] `/crm/tasks?tab=history` opens History; `/crm/history` redirects there.
- [ ] No access to `/client-lifecycle`, `/crm/performance`, `/sales-target` (No access page, not in sidebar).

### Marketeer (`adam-wael`)
- [ ] `/crm/requests`: own requests only, no Salesperson filter.
- [ ] No "New meeting" button on `/meetings` (permission `submit_outside_meeting` off by default).
- [ ] Deals: sees deals from own submitted leads / as MarketingAgent, own commission line only.
- [ ] No access to Team Pipeline, Team Performance, Sales Targets.

### Operations Admin (`youssef-tarek`)
- [ ] No Client Requests, Daily Tasks, Meetings, Team Pipeline or Sales Targets in the sidebar; direct URLs show No access.
- [ ] Leads: read-only (no note delete button, no actions).
- [ ] Deals: all deals, every commission figure hidden; no Delete.
- [ ] After the id repair: Attendance for a past field visit still shows its meeting.

### Finance (`layla-hassan`)
- [ ] `/sales-target` works (period picker, ranking, empty state); no Team Pipeline.
- [ ] Deals: full figures; delete asks for confirmation on desktop and cards.
- [ ] No Leads, Client Requests or Meetings.
- [ ] Finance › Employees Attendance: a deleted extra-task deduction no longer counts.

### Any role, once per browser (follow-up 1)
- [ ] In a browser that has old demo data, after load `localStorage.opshub_request_ids_migrated_v1` is set and `opshub-demo-requests-v1` has no duplicate visit or excuse ids; Meetings, Approvals and Attendance still show the same records.

## 4. Open items (not done, stated plainly)

- **Delete without confirmation on pages not yet redesigned (Phase 6):** HR › Office & Schedule › Holidays remove (`admin-panel.tsx` `handleRemove`), Profile › Documents › remove attachment (`employee-profile.tsx`). Inline confirmations (not ConfirmDialog) remain in Admin › Roles, Admin › Users, Admin › Departments, Announcements, Profile document delete, Office Supplies and Leads lead delete — they do confirm.
- **Team Pipeline (critique P2/P3):** Requests/Meetings tabs have no search or date range; the person filter has three names ("All sales agents", "All People", "All salespeople"); `ToolbarFilter` is a native select; mobile Deals tiles wrap "EGP"; Meetings tab still renders nothing while loading.
- **Ids still built from `Date.now()`** outside this scope: `hr-requests-store` (vacations, letters), announcements, departments, chat groups, custom documents, admin zones.
- **Live-location relay** is keyed by meeting id in server memory; it is not migrated (it expires after 90 s and resets on restart).
- **CLAUDE.md "Pending" item 7** (Broker "Submit deal") reads as not started, but `components/deals/submit-deal.tsx`, `approve-deal.tsx` and the `Pending approval` status already exist in the code (added before Phase 5b). Left as is; needs a decision on whether that item is closed.
- `d2e7e21` and `4e2b1b5` are the same change committed twice (history only).
