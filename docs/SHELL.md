# App shell and page layout (Phase 4)

How every page under `app/(app)` sits inside the shell. Phases 5–7 follow this when they rebuild page bodies.

## What the shell provides

| Region | Component | Notes |
|---|---|---|
| Skip link | `components/app-shell.tsx` | First focusable element, jumps to `#main-content` |
| Sidebar (md and up) | `components/shell/sidebar.tsx` | `<aside>` → `<nav aria-label="Main">`. 256 px, or 72 px collapsed (per user, `opshub_sidebar_collapsed:<employeeId>`) |
| Sidebar (below 768 px) | `components/shell/mobile-nav.tsx` → `MobileSidebarSheet` | Same component in a left Sheet |
| Broker bottom nav (below 768 px) | `MobileBottomNav` | Home · Leads · Daily Tasks · Meetings · More |
| Top bar | `components/shell/topbar.tsx` | `<header>`, sticky, 64 px: sidebar toggle, breadcrumbs, search (Ctrl/Cmd+K), Chats button (`chat-launcher.tsx`, unread badge, hidden on `/chat`), bell |
| Content | `<main id="main-content">` | The **one** content container (below) |
| Floating dock | `components/shell/floating-dock.tsx` | Chats panel hanging under the top bar (opened from the top bar, Esc returns focus to the Chats button); Lead Ask banner bottom right, `z-40`. Nothing else floats over content (Phase 6c: the old floating chat button covered rows and bottom actions) |
| Command palette | `components/shell/command-palette.tsx` | Pages, leads, employees, applications, filtered by access |

**Where things come from**
- Sidebar items and their order: `lib/nav-config.ts`. Who sees an item: `canAccessRoute()` from `lib/access.ts` only. To add a page, add its `ROUTE_ACCESS` rule, then a `NAV_GROUPS` entry (or `EXTRA_PAGES` if it should not be in the sidebar).
- Badge counts: `lib/nav-badges.ts`, kept live by `components/shell/use-nav-badges.ts`.
- Palette results: `lib/command-palette.ts`. Record links: `/leads?lead=<id>`, `/profile?employeeId=<id>`, `/hr?tab=recruitment&application=<id>`.

## The content container

```
mx-auto w-full max-w-[1440px]
px-4 pt-5   sm:px-6 sm:pt-6   lg:px-8
pb-24  (pb-40 below md when the broker bottom nav shows)
```

- Pages do **not** add their own outer max width, outer padding or `min-h-screen`. A page that wants a narrower reading column (a form, a document) adds `max-w-3xl` on its own body, inside the container.
- The bottom padding keeps the last row clear of the Lead Ask banner and the bottom nav. Do not position page content `fixed` in the bottom-right corner.
- Below 768 px, a page body that is wider than the screen scrolls sideways inside the container instead of widening the page (the top bar, dock and bottom nav stay anchored). Treat that as a bug in the page: tables go in their own `overflow-x-auto` wrapper and tab strips scroll.
- The top bar is sticky (`h-16`, `z-30`). In-page sticky elements use `top-16` and `z-20` or below.
- Layers: page content < `z-20`; top bar and sidebar `z-30`; dock and bottom nav `z-40`; dialogs, sheets, dropdowns `z-50`.

## PageHeader pattern

Every page starts with exactly one `<h1>`, rendered by `<PageHeader>` from `components/ui/page-header.tsx`:

```tsx
<PageHeader
  title="Leads"                                  // matches the sidebar label
  description="Every lead you can work, with the next action first."  // optional, one sentence
  actions={<Button>Add lead</Button>}            // optional, primary action last (right)
/>
{/* page body */}
```

- `title` uses the sidebar label (the top bar breadcrumb already shows the group).
- Do **not** pass `eyebrow`: the breadcrumb carries that context, and a label above the heading is banned by the impeccable craft floor. The prop stays only until the last caller is migrated.
- Tabs go directly under the header. A deep-linkable tab reads `?tab=` on mount.
- Embedded workspaces (for example the attendance workspace inside My Requests) must not render a second `<h1>`; use `<Section>` headings.
- Home (`/`) is frozen and keeps its own hero; it does not use PageHeader.

## Accessibility contract

- Landmarks: one `<aside>` + `<nav aria-label="Main">`, one `<header>`, one `<main id="main-content" tabIndex={-1}>`; the bottom nav is `<nav aria-label="Quick navigation">`, the breadcrumb `<nav aria-label="Breadcrumb">`.
- `aria-current="page"` on the active sidebar link, bottom-nav link and the last breadcrumb.
- Sidebar: Tab moves through items; Arrow Up/Down, Home and End move between links. Collapsed items show a tooltip with the label (and count).
- Palette: ARIA combobox + listbox; arrows, Home/End, Enter, Esc. Focus returns to the trigger on Esc; after opening a result, focus moves to `<main>`. The mobile menu sheet does the same.
- Badge counts are announced as text (for example "Leads, 3 urgent leads to open"); the visible pill is `aria-hidden`.
- No bounce or ring animation on the bell; motion uses the duration tokens, which `prefers-reduced-motion` zeroes.
