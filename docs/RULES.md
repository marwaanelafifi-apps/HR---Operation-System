# OpsHub — Working Rules

These rules apply to every phase of the redesign. The phase plan lives in [AUDIT.md](AUDIT.md).

## Rules (permanent)

1. Do not change the Home dashboard's content, data, widgets, order or logic (`components/home-dashboard.tsx` and `components/home-competition-section.tsx`). They may only inherit approved global token/font changes.
   - **Phase 5a one-time exception (colours only):** purple/violet/indigo classes in those two files were replaced with brand/category-palette tokens: `bg-purple-400` → `bg-brand-500` (Won dot), `bg-purple-50/text-purple-600` → `bg-info-50/text-info-700` (HR Letter icon), `bg-violet-500` → `bg-brand-500` and `bg-indigo-500` → `bg-blue-500` (competition avatar palette). No content, layout, data or logic was changed.
   - **Phase 8 one-time exception (accessibility only, approved 2026-12-15):** in those two files, (a) low-contrast grey text (`text-slate-400`, and `text-slate-500` without a dark override) became the `text-muted` token, which passes AA in light and dark; decorative icons, icon-only close buttons and the notes placeholder kept their colour; (b) the call and WhatsApp icon links in the Leads, Client Meetings and Client Requests rows got accessible names ("Call <client>", "WhatsApp <client> (opens in a new tab)"), and their phone icon is `aria-hidden`; (c) the 106 px sideways scroll for Brokers at 390 px was removed: the card row is `grid-cols-1` below `lg`, each card `min-w-0`, and in Client Requests rows the budget and date no longer wrap (the source shortens instead). Side effect of (c): the call / WhatsApp buttons and "See all" links that sat off-screen at 390 px are now visible. No content, widgets, data, order or logic changed. Before / after: `docs/screenshots/phase-8/{desktop,mobile}-p8-home-{ceo,broker}-{before,after}-{light,dark}.png` (`HOME_SHOT=before|after npm run screenshots -- --phase 8 --pages home`). The rest of rule 1 still applies.
2. Never change business logic, store shapes or localStorage keys unless it is an approved fix listed in the plan.
3. Follow CLAUDE.md: `useIdentity()` only (no hard-coded employee ids/names), helpers from `lib/format.ts`, `<WAIcon />` only, strict TypeScript, label demo actions honestly.
4. Work phase by phase using the phase plan in `docs/AUDIT.md`. Stop at the end of each phase, summarize, and wait for approval.
5. After every phase: typecheck, lint, build and tests must pass.
6. Small, reviewable changes; never rewrite a large file in one go.
7. Use the impeccable skill for all design work.
8. Commit after each logical group of changes with clear messages.

## Decisions (approved after Phase 0)

### 1. Phase 1 safety and correctness fixes: all approved
- **/forgot-password:** never show a reset link on screen. Show a neutral message ("If this email is registered, contact HR to reset your password"). Admins get a "Generate reset link" action in the Users tab and send it to the employee via WhatsApp (reuse `<WAIcon />` and the welcome-message pattern).
- **Passwords:** hashed-only. Remove every plaintext password from mock-data/seed and the write-back logic. Seed accounts get a hashed password plus `mustChangePassword: true`. Any stored plaintext is migrated to a hash on load, then the plaintext field is deleted.
- **Tokens:** `crypto.getRandomValues` / `crypto.randomUUID` for reset, application, exam and welcome tokens, in one helper in `lib/`.
- **Route guards:** one central role/permission guard used by every page in `app/(app)`, not just the sidebar. Unauthorized users get a clean "No access" page. The legacy `/settings` page is removed or redirected.
- **Deals:** record the real creator from `useIdentity()`.
- **hasUserAccount:** remove the auto-migration; derive "has login" from `passwordHash` everywhere.
- **"Today":** a local-date helper in `lib/format.ts` (browser local, not UTC) replaces all UTC call sites.
- Re-enable pinch-zoom and fix the viewport warnings in `app/layout.tsx`.
- Fix lint warnings in files that are touched; leave the rest for later.
- Update CLAUDE.md wherever it is out of date.

### 2. Deals visibility
| Role | Deals visible | Commission figures |
|---|---|---|
| Broker | deals where they are a party (Sales, TeamLeader, Supervisor) | own line only; others' amounts hidden |
| Marketeer | deals from leads they submitted + deals where they are MarketingAgent | own line only |
| Sales Manager, CEO / Owner, Finance | all | full |
| Operations Admin | all | hidden |

### 3. Lead phone numbers
- Operations Admin keeps full access.
- Finance sees masked numbers (e.g. `0115•••••076`).
- CSV export only for Sales Manager, CEO / Owner and Operations Admin.

### 4. Global visual changes
Both approved: darker secondary text for contrast, and an Arabic-capable font. Home content and layout stay unchanged. Before/after screenshots of Home are required.

### 5. Dependencies
Radix Dialog, Tabs, Select, Popover and Toast are approved. Vitest is approved as a dev dependency.

### 6. Permission switches
Wire up the switches that map to existing screens. Hide the ones that need a backend, with the note "Available after backend phase". No switch may exist that does nothing.

### 7. Sidebar
Approved as proposed in AUDIT.md §9. Home stays first; the notifications bell lives in the top bar.

### 8. Tests
Vitest, with tests for the Phase 1 fixes: token helper, local-date helper, deals visibility, phone masking, password migration.

## Decisions (approved after Phase 1)

1. **Deal creation** stays limited to CEO / Owner, Sales Manager and Finance. Backlog (Phase 5): a Broker "Submit deal" form that creates a "Pending approval" deal without commission fields; a Sales Manager completes the split and approves it.
2. **Default permission changes** from Phase 1 are approved.
3. **Marketeers** losing "New client meeting" is approved.
4. **Leads access:** Operations Admin keeps read access to all leads with full numbers and CSV export. **Finance has no Leads access at all** (route rule, sidebar, notifications, links); Finance works from Deals only. `maskPhone` and its tests stay.
5. **Operations Admin is read-only in Leads:** no status changes, actions, notes or assignment. Read plus export only.
6. **Identity switcher:** shown only when `NEXT_PUBLIC_DEMO_MODE=true` (default false, documented in `.env.example`). When shown, only CEO / Owner may use it. When off, identity always comes from the logged-in session. Covered by tests.
