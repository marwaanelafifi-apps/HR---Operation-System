"use client";

// App shell: skip link, sidebar (rail on md+, sheet below), top bar, content container,
// floating dock, command palette and the broker bottom nav. The pieces live in components/shell/.
//
// Page layout pattern for every page under app/(app) (see docs/SHELL.md):
// the shell provides the container (max width + padding) and the top-bar breadcrumbs;
// a page renders <PageHeader title description actions /> first, then its body. No page adds
// its own outer max-width or page padding.

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { IdentityProvider, useIdentity, useIdentityReady } from "@/components/identity-context";
import { NoAccess } from "@/components/no-access";
import { LeadAskPopup } from "@/components/lead-ask-popup";
import { TooltipProvider } from "@/components/ui/tooltip";
import { canAccessRoute } from "@/lib/access";
import { clearSession } from "@/lib/employees-store";
import { activeNavItem, bottomNavItems, contextBreadcrumbs, navContextPath, visibleNavGroups } from "@/lib/nav-config";
import { loadSidebarCollapsed, saveSidebarCollapsed, loadTheme, saveTheme } from "@/lib/shell-prefs";
import { Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";
import { CommandPalette } from "@/components/shell/command-palette";
import { MobileBottomNav, MobileSidebarSheet } from "@/components/shell/mobile-nav";
import { FloatingDock } from "@/components/shell/floating-dock";
import { useNavBadges } from "@/components/shell/use-nav-badges";

function AppShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const identity = useIdentity();
  const ready = useIdentityReady();
  const role = identity.employeeRole;
  const mainRef = useRef<HTMLElement>(null);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [dark, setDark] = useState(false);

  // Collapse choice and theme are remembered per user in this browser.
  useEffect(() => {
    if (ready) {
      setCollapsed(loadSidebarCollapsed(identity.employeeId));
      setDark(loadTheme(identity.employeeId));
    }
  }, [ready, identity.employeeId]);

  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  // Ctrl/Cmd+K opens the palette from anywhere (once the identity is known).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && ready) {
        e.preventDefault();
        setPaletteOpen(o => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready]);

  const groups = ready ? visibleNavGroups(role) : [];
  // HR on someone else's profile is HR work: sidebar and breadcrumbs say so. Read from the URL in an
  // effect (useSearchParams here would need a Suspense boundary around every page).
  const [viewedEmployee, setViewedEmployee] = useState<string | null>(null);
  useEffect(() => { setViewedEmployee(pathname === "/profile" ? new URLSearchParams(window.location.search).get("employeeId") : null); }, [pathname]);
  const canOpenHR = canAccessRoute("/hr", identity.employeeRole);
  const activeHref = activeNavItem(navContextPath(pathname, viewedEmployee, identity.employeeId, canOpenHR))?.href;
  const crumbs = contextBreadcrumbs(pathname, viewedEmployee, identity.employeeId, canOpenHR);
  const badges = useNavBadges(identity, ready);
  const bottomItems = ready ? bottomNavItems(role) : [];
  const hasBottomNav = bottomItems.length > 0;

  function toggleCollapsed() {
    setCollapsed(c => {
      saveSidebarCollapsed(identity.employeeId, !c);
      return !c;
    });
  }

  function signOut() {
    clearSession();
    router.replace("/login");
  }

  // After following a link from the palette or the mobile menu, focus lands on the page.
  const focusMain = useCallback(() => {
    requestAnimationFrame(() => mainRef.current?.focus({ preventScroll: true }));
  }, []);

  const sidebarProps = {
    groups, activeHref, badges, ready, dark,
    onToggleDark: () => setDark(d => {
      const next = !d;
      saveTheme(identity.employeeId, next);
      return next;
    }),
    onSignOut: signOut,
  };

  return (
    <TooltipProvider delayDuration={300}>
      <div className="min-h-screen bg-surface-page text-primary">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-brand-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Skip to content
        </a>

        {/* Desktop / tablet rail */}
        <aside
          aria-label="Sidebar"
          className={cn(
            "fixed inset-y-0 left-0 z-30 hidden transition-[width] duration-normal md:block",
            collapsed ? "w-[72px]" : "w-64",
          )}
        >
          <Sidebar {...sidebarProps} collapsed={collapsed} />
        </aside>

        {/* Phones: the same sidebar in a sheet */}
        <MobileSidebarSheet open={mobileOpen} onOpenChange={setMobileOpen} onNavigated={focusMain} sidebar={sidebarProps} />

        <div className={cn("flex min-h-screen min-w-0 flex-col transition-[padding] duration-normal", collapsed ? "md:pl-[72px]" : "md:pl-64")}>
          <Topbar crumbs={crumbs} collapsed={collapsed} onToggleCollapsed={toggleCollapsed} onOpenMenu={() => setMobileOpen(true)} onOpenSearch={() => ready && setPaletteOpen(true)}
            chatOpen={chatOpen} onToggleChat={() => ready && setChatOpen(o => !o)} />

          <main id="main-content" ref={mainRef} tabIndex={-1} className="flex-1 focus:outline-none">
            <div
              className={cn(
                "mx-auto w-full max-w-[1440px] px-4 pt-5 sm:px-6 sm:pt-6 lg:px-8",
                // On phones a page body wider than the screen scrolls sideways inside this
                // container instead of widening the page, so the top bar, dock and bottom nav stay put.
                "max-md:overflow-x-auto",
                // Keeps the last row of every page clear of the Lead Ask banner (and bottom nav).
                hasBottomNav ? "pb-40 md:pb-24" : "pb-24",
              )}
            >
              {!ready ? null
                : canAccessRoute(pathname, role) ? children
                : <NoAccess role={role} />}
            </div>
          </main>
        </div>

        {ready && <FloatingDock aboveBottomNav={hasBottomNav} chatOpen={chatOpen} onChatOpenChange={setChatOpen} />}
        {ready && <MobileBottomNav items={bottomItems} activeHref={activeHref} badges={badges} onOpenMore={() => setMobileOpen(true)} />}
        <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onNavigated={focusMain} />
        <LeadAskPopup />
      </div>
    </TooltipProvider>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <IdentityProvider>
      <AppShellInner>{children}</AppShellInner>
    </IdentityProvider>
  );
}
