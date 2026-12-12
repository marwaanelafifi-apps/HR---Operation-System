# Phase 6: People & Operations (closed)

Branch `phase-6-people-ops`. Phase 6 moved Settings, Recruitment, HR, Employee Profile, My Requests, Attendance, Finance, Office Supplies and Chats onto the shared design system. It also put the approved attendance, excuse and payroll rules in place (6e).

Scores are Nielsen's 10 heuristics, each 0–4, so the maximum is 40. Isolated reviewers each scored one page; repeat scores of an unchanged page vary by about ±1.

## Who must be told

| Audience | What changed for them |
|---|---|
| **HR** | Leave counts **working days** (days off and holidays are not counted). **Emergency (casual)** leave may start today or up to 3 days back. Employees can **withdraw** a pending request. Declining needs a reason. **Bulk approve** leaves overlapping leave unticked. HR edits salaries in the profile (audit-logged). The **deduction table is 15 min → ¼ day, 30 min → ½ day, more than 30 → 1 day**. Excuse time is **4 hours per month, counted in minutes**. Planned excuses need **one day's notice**. |
| **Finance** | New **Month end** tab: unused excuse time cancels late/early deductions, with Preview / Apply / Undo. **Payroll close** locks the month; only CEO / Owner can reopen. New read-only **Salaries** tab with CSV. **Early leave is deducted from 2026-12-12**. Late and early on one day add up. Days with no record are not charged as absences. |
| **Employees (all)** | A same-day dialog after a late check-in or early check-out offers: use excuse time, accept the deduction, or decide later (until the end of that day). Pending requests can be withdrawn. My Requests is at `/requests`. The profile shows the same deduction figures as Attendance. |
| **Brokers / Sales** | Same as employees. Chats has a new layout, Enter sends, and the top-bar panel opens a conversation on the full page. The Sales Manager sees only their team's work information on a profile. |
| **CEO / Owner** | Only role that can reopen a closed payroll month. The demo identity switcher shows only in demo mode. Inactive employees cannot sign in, and deactivating someone ends their session. |

## Checklist with commits

### 6a: Settings and Team Pipeline
- [x] Split `admin-panel.tsx` into `components/admin` + `components/hr` (behaviour-preserving): `27de8be`
- [x] Settings shell with `?tab=`; CRM Task Rules move into Settings: `929c70d`
- [x] Users redesign with self / last-CEO guards: `7292dd2`
- [x] Roles, Zones, Locks, Departments, Projects, Audit redesign: `158117a`; after-critique fixes: `a96697c`
- [x] Team Pipeline filters, one salesperson filter, Deals tiles: `1561cca`
- [x] `uid()` ids in remaining stores + one-time duplicate repair: `79f180c`
- [x] ESLint ignores tool folders: `72cc27f`; Broker "Submit deal" item closed: `1d2a9eb`

### 6b: Recruitment and shell
- [x] Split Recruitment (behaviour-preserving): `10833cc`
- [x] Recruitment redesign (list/board, sticky header, tabs, dialogs): `07d36d5`; after-critique: `3e36bfa`; docs: `722b5d9`
- [x] Inactive employees cannot sign in; deactivation ends sessions: `04e4dbc`
- [x] Checkbox / Switch 3:1 contrast: `c1c7dad`; shell note, avatar, favicon: `86a305c`

### 6c: HR, Profile, My Requests
- [x] Split HR workspace and Profile (behaviour-preserving): `a21827b`
- [x] HR shell, Employees, Announcements: `9ff06bf`; Approvals queue: `df61fe6`; Office & Schedule, Holidays: `1573999`
- [x] Employee Profile redesign: `6b8268f`; My Requests at `/requests`: `978bebb`
- [x] Unambiguous dates app-wide: `f65b26d`; Dialog/Sheet focus return: `60a6256`; Chats button in the top bar: `7202bd2`
- [x] HR letter / excuse forms use the signed-in user: `feaadaa`; HR tab links: `27abaad`; Recruitment due chip, sort, previous/next: `dfef13f`
- [x] Screenshot suites: `4b1437c`; after-critique: `2d3fb0b`; docs: `78c442b`

### 6d: HR request rules, Attendance and Finance
- [x] A1 withdraw: `02317a7` · A2 profile privacy: `6d1aebf` · A3 owner by employee id: `7bf982a` · A4 emergency leave: `0443b73` · A5 working days: `381ffb5`
- [x] A6 announcements by HR roles: `f5997ab` · A7 balance, overlaps, bulk approve: `52d0067`, `e4fe7c9` · A8 profile tab in URL: `1956d0a`
- [x] Split Attendance and Finance: `63942c8`; redesign, stamps name the person: `3426b6f`; after-critique: `7e597cd`, `e417a99`; P1s: `d7f1f52`; `2012b6d`

### 6e: Payroll rules, Profile, Office Supplies, Chats
- [x] A1 deduction table 15/30/31 as the only source: `aec3455`
- [x] A2 attendance records per person (one-time migration): `5530379`
- [x] A3 excuse coverage, same-day choice, hours left: `832de49`
- [x] A4/A5 HR and payroll switches, Month end, Salaries, payroll close: `d6eccc9`; rules in CLAUDE.md: `37ad04b`, `76155b8`; closed-month adjustments: `967061a`
- [x] Profile: Sales Manager view: `0c1f019`. Attendance figures shared with Attendance: `8d82b5e`. Critique fixes: `e3391cb`, `2172811`, `a671b46`
- [x] Finance on phones + screenshot checks: `097aaa2`
- [x] Office Supplies redesign (17 new tests with `lib/chat-view`): `271c3f9`
- [x] Chat P0, a sent or incoming message not showing in the open thread: `4f6f76e`
- [x] Chats split (behaviour-preserving): `53f2cf4`. Redesign: `93ac097`

## Critique scores (before → after)

| Page | Before | After |
|---|---|---|
| Team Pipeline / Client Requests (5b→6a) | 20 / 19 | n/a |
| Settings | 17 | 26 |
| Recruitment | 17 | 29 (23 after first pass) |
| HR | 19 | 28 |
| My Requests | 20 | 28–29 |
| Employee Profile | 18 | 28 (6c), 25 at the start of 6e, then 27 → 27 → 26 → 27 → **29** (final reviewer told that device-local check-ins are a documented prototype constraint, not a defect) |
| Attendance | 21 | 34 |
| Finance | 16 | 32 |
| Office Supplies | 16 | 29 |
| Chats | 17 | 27 |

## Behaviour and business-rule changes

All rule changes in 6e were approved before they were built (2026-12-12). The full rules are in CLAUDE.md, under *Attendance, excuse and deduction rules*.

**Payroll and attendance (6e):**
- Excuse allowance: 4 h per month, counted in exact minutes.
- Planned excuse: at least one day before the excuse day.
- Excuses of 30 minutes or less are still approved automatically.
- Deduction table: 15 / 30 / 31 minutes. A stored table still at the old 15/30/60 default was replaced once (flag `opshub_deduction_table_v2`); hand-edited tables were kept.
- Early leave is deducted from 2026-12-12. Late and early on one day add up, with no cap.
- New storage keys: `opshub_month_end_v1` and `opshub_payroll_close_v1`.
- Attendance records are per person: `opshub-demo-attendance:<id>:<date>`, moved once with the flag `opshub_attendance_per_person_v1`.
- Permissions: `approve_excuse` was retired. New: `salary_view`, `payroll_manage`, `payroll_close`, `payroll_reopen`.
- People data now follows `hr_manage`, not the role's name.

**HR (6d):** withdraw, emergency leave, working-day leave, profile privacy, announcements by HR roles, and requests keyed by employee id. Each data move ran once with its flag: `opshub_leave_working_days_v1`, `opshub_request_owner_ids_v1`.

**Profile:**
- The employee's own Attendance tab shows Attendance's own Deductions / Bonuses / Net.
- HR sees manager adjustments only, plus a link to Finance (check-ins live on each device).
- An employee sees only the documents HR asked for.
- HR's empty editable fields say "Not set · Add".

**Office Supplies (UI only):**
- New layout: tabs in `?tab=`, sortable table with cards below 1024 px, details Sheet, and a cost Dialog when a request moves to Done.
- No rule, permission or storage change.

**Chats (UI only):**
- The open conversation is in `?c=`.
- Enter sends and Shift+Enter adds a line.
- Delete is confirmed.
- No rule, permission or storage change. Group creation is still for full-access roles, and any member may still edit or delete a group.

## Open items

**Decisions waiting for approval** (nothing changed until approved):
1. Supplies:
   - require a cost before Done;
   - let a requester withdraw a New request;
   - remove Finance's delete;
   - send notifications;
   - date expenses by a new `doneAt` instead of `createdAt`;
   - let the office team write a note (`adminNote` has no input today);
   - an emptied cost should clear the old cost (today `cost ?? r.cost` keeps it, and Finance still counts it).
2. Chats: who may edit or delete a group (today, any member).
3. Settings: `LOGIN_MANAGER_ROLES` is role-name based (could become a permission switch).
4. Employee document upload: confirm the review step.

**Known gaps:**
- Chats:
  - a failed browser save (storage full, for example after a 2 MB attachment) is swallowed; the message shows "Sent" and is gone after a reload. The proposed fix: `sendMessage` reports failure and the composer keeps the draft.
  - The top-bar chat panel (`components/shell/floating-chat.tsx`, 436 lines) still has its own older bubbles and composer. It shares the store and the unread badge, and it can now open a conversation in Chats.
  - There are no per-message actions (copy, delete own message).
- Office Supplies: the toolbar filters are native selects.
- Profile: a Sales Manager's "Back" button does not name where it goes.
- From earlier phases: the Home dashboard and the Leads pickers still read the static employee list; demo mode cannot be enabled in the Docker build (no `NEXT_PUBLIC_*` build args); everything needs a backend (auth, RBAC, storage).

## Manual test checklist per role

Sign in with each demo account (the password is handed out separately). Use one browser, because data lives in localStorage.

**CEO / Owner (`karim-mansour`)**
- [ ] Settings: change a role switch, Save, reload: it is kept. Try to deactivate yourself: refused with the reason.
- [ ] Finance › Month end: Preview, Apply, Undo. Close the month, then reopen it (CEO only). A closed month refuses a new manager deduction.
- [ ] HR › Employees › a profile: Documents shows "Request all n". Mark one received: a green confirmation appears. Overview "Not set · Add" opens Edit.
- [ ] Chats: New group, send with Enter, Shift+Enter adds a line, Group info › Delete asks first.

**Sales Manager (`omar-nasser`)**
- [ ] Team Pipeline: Requests / Meetings / Deals / Targets tabs keep `?tab=`.
- [ ] Open a team member's profile: work information only, a "Back" button, no Documents tab. Another department's profile says "You can't open this profile".
- [ ] Performance › adjustments in a closed payroll month show "Payroll closed".

**Broker (`ahmed-khalil`)**
- [ ] Attendance: check in late, then the same-day dialog: use excuse time / accept deduction / decide later. The Month tiles match My profile › Attendance.
- [ ] My requests: an excuse for today is refused (one day's notice). Withdraw a pending request.
- [ ] Office Supplies: New request, then see it under New. Chats on a phone: list → thread → Back.

**Marketeer (`adam-wael`)**
- [ ] Leads: only own submitted leads. Deals: only own lines.
- [ ] Office Supplies and Chats work as for the Broker. No Settings, HR or Finance in the sidebar.

**Operations Admin (`youssef-tarek`)**
- [ ] HR › Approvals: decline needs a reason. Bulk approve leaves overlapping leave unticked.
- [ ] Office Supplies: change a status to Done, then the cost dialog. Delete asks first.
- [ ] Leads are read-only. Deals hide commissions.

**Finance (`layla-hassan`)**
- [ ] Finance › Employees Attendance: a person without check-ins on this device shows "No record" and Absent "—". CSV export works.
- [ ] Finance › Salaries is read-only. Office Supplies Expenses tiles match fulfilled costs. No `/hr` and no profiles.
