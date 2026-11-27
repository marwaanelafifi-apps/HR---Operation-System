"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BarChart3, Bell, CalendarDays, Check, CheckSquare, ClipboardCheck, Clock3, ChevronDown, FileText, GitMerge, History, LayoutDashboard, ListChecks, Megaphone, Menu, Moon, Receipt, Settings2, Shield, Sun, UserRound, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { onRequestsChanged, pendingCount } from "@/lib/requests-store";
import { loadLeads } from "@/lib/leads-store";
import { IdentityProvider, useIdentity, saveIdentity } from "@/components/identity-context";
import { loadEmployees, type Employee } from "@/lib/employees-store";
import { getNotifications, type AppNotification } from "@/lib/notifications";
import { onCRMChanged } from "@/lib/crm-store";

// Role visibility — "*" = everyone with any role
type NavItem = { href: string; label: string; icon: typeof LayoutDashboard; roles: readonly string[] | "*" };
const ALL_SALES: readonly string[] = ["CEO / Owner", "Sales Manager", "Broker", "Marketeer"];
const MANAGEMENT: readonly string[] = ["CEO / Owner", "Sales Manager"];
const ADMIN_ONLY: readonly string[] = ["CEO / Owner", "Operations Admin"];
const FINANCE_ONLY: readonly string[] = ["CEO / Owner", "Finance"];

const groups: { label: string; items: NavItem[] }[] = [
  {
    label: "My work",
    items: [
      { href: "/", label: "Home", icon: LayoutDashboard, roles: "*" },
    ],
  },
  {
    label: "HR",
    items: [
      { href: "/requests/excuse", label: "HR & Attendance", icon: Clock3, roles: "*" },
    ],
  },
  {
    label: "CRM",
    items: [
      { href: "/crm/tasks", label: "Daily Tasks", icon: ListChecks, roles: ALL_SALES },
      { href: "/crm/requests", label: "Client Requests", icon: Users, roles: ALL_SALES },
      { href: "/meetings", label: "Client Meetings", icon: CalendarDays, roles: ALL_SALES },
      { href: "/crm/history", label: "My Tasks History", icon: History, roles: ALL_SALES },
    ],
  },
  {
    label: "Marketing",
    items: [
      { href: "/leads", label: "Leads", icon: Megaphone, roles: ALL_SALES },
    ],
  },
  {
    label: "Management",
    items: [
      { href: "/crm/performance", label: "Team Performance", icon: BarChart3, roles: MANAGEMENT },
      { href: "/client-lifecycle", label: "Client Lifecycle", icon: GitMerge, roles: MANAGEMENT },
      { href: "/approvals", label: "Approvals", icon: CheckSquare, roles: MANAGEMENT },
      { href: "/finance", label: "Finance", icon: Receipt, roles: FINANCE_ONLY },
      { href: "/crm/settings", label: "CRM Tasks", icon: Settings2, roles: ADMIN_ONLY },
      { href: "/admin", label: "Admin panel", icon: Shield, roles: ADMIN_ONLY },
    ],
  },
];

function canAccess(item: NavItem, role: string): boolean {
  if (item.roles === "*") return true;
  return item.roles.includes(role);
}

const allItems = groups.flatMap((g) => g.items);

function activeHref(pathname: string) {
  const matches = allItems.filter((i) => (i.href === "/" ? pathname === "/" : pathname === i.href || pathname.startsWith(i.href + "/")));
  return matches.sort((a, b) => b.href.length - a.href.length)[0]?.href;
}


// ── Sound: Web Audio API beep (no file needed) ────────────────────────────────
function playNotificationSound() {
  try {
    const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.4);
  } catch { /* AudioContext not available */ }
}

// ── Browser notification ──────────────────────────────────────────────────────
async function sendBrowserNotification(title: string, body: string) {
  if (!("Notification" in window)) return;
  if (Notification.permission === "default") {
    await Notification.requestPermission();
  }
  if (Notification.permission === "granted") {
    new Notification(title, { body, icon: "/Logo.png" });
  }
}

// ── Notification dropdown ─────────────────────────────────────────────────────
const TONE_DOT: Record<string, string> = {
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger:  "bg-rose-500",
  default: "bg-[#0B4F4B]",
};
function NotificationDropdown({ onClose, notifications, unreadCount, readIds, onMarkAllRead }: { onClose: () => void; notifications: AppNotification[]; unreadCount: number; readIds: Set<string>; onMarkAllRead: () => void }) {
  return (
    <div className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-[#DCE9E6] bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-[#DCE9E6] px-4 py-3 dark:border-slate-700">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</span>
          {unreadCount > 0 && (
            <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{unreadCount}</span>
          )}
        </div>
        {unreadCount > 0 && (
          <button onClick={onMarkAllRead} className="text-xs font-semibold text-[#0B4F4B] hover:underline dark:text-[#8FD4C6]">
            Mark all read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="px-4 py-8 text-center">
          <p className="text-sm text-slate-400">No notifications yet.</p>
          <p className="mt-1 text-xs text-slate-400">Updates about your meetings, excuses, leads, and tasks will show here.</p>
        </div>
      ) : (
        <ul className="max-h-80 overflow-y-auto divide-y divide-[#DCE9E6] dark:divide-slate-800">
          {notifications.map(n => {
            const unread = n.unread && !readIds.has(n.id);
            const dot = TONE_DOT[n.tone ?? "default"] ?? TONE_DOT.default;
            const inner = (
              <>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${unread ? dot : "bg-slate-200 dark:bg-slate-700"}`} />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm ${unread ? "font-semibold text-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-400"}`}>{n.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">{n.desc}</p>
                </div>
                <span className="shrink-0 text-[11px] text-slate-400">{n.time}</span>
              </>
            );
            return (
              <li key={n.id} className={`${unread ? "bg-[#F5F8F7] dark:bg-[#0F1E1C]" : ""}`}>
                {n.href ? (
                  <Link href={n.href} onClick={onClose} className="flex items-start gap-3 px-4 py-3 hover:bg-[#E8F3F1] dark:hover:bg-[#133E3C]">{inner}</Link>
                ) : (
                  <div className="flex items-start gap-3 px-4 py-3">{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="border-t border-[#DCE9E6] dark:border-slate-700">
        <Link
          href="/notifications"
          onClick={onClose}
          className="flex w-full items-center justify-center py-3 text-sm font-semibold text-[#0B4F4B] hover:bg-[#E8F3F1] dark:text-[#8FD4C6] dark:hover:bg-[#133E3C]"
        >
          View all notifications
        </Link>
      </div>
    </div>
  );
}

// ── User switcher ─────────────────────────────────────────────────────────────
function UserSwitcher() {
  const identity = useIdentity();
  const [open, setOpen] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setEmployees(loadEmployees().filter(e => e.status !== "Inactive"));
  }, []);

  useEffect(() => {
    if (!open) return;
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  function switchTo(emp: Employee) {
    saveIdentity(emp.id);
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative ml-2 border-l border-[#DCE9E6] pl-4 dark:border-slate-800">
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-2.5 rounded-lg px-1 py-1 transition hover:bg-[#E8F3F1] dark:hover:bg-[#133E3C]"
      >
        <Avatar name={identity.employeeName} className="h-8 w-8 bg-[#0B4F4B]" />
        <div className="hidden leading-tight sm:block text-left">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{identity.employeeName}</p>
          <p className="text-xs text-slate-500">{identity.employeeRole}</p>
        </div>
        <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-[#DCE9E6] bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-[#DCE9E6] px-4 py-2.5 dark:border-slate-700">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Switch user (simulation)</p>
          </div>
          <ul className="max-h-72 overflow-y-auto py-1">
            {employees.map(emp => (
              <li key={emp.id}>
                <button
                  onClick={() => switchTo(emp)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-[#E8F3F1] dark:hover:bg-[#133E3C]"
                >
                  <Avatar name={emp.name} className="h-7 w-7 shrink-0 bg-[#0B4F4B] text-xs" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{emp.name}</p>
                    <p className="truncate text-xs text-slate-500">{emp.role}</p>
                  </div>
                  {emp.id === identity.employeeId && <Check className="h-4 w-4 shrink-0 text-[#0B4F4B] dark:text-[#8FD4C6]" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── App shell inner (needs identity context) ──────────────────────────────────
function AppShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const identity = useIdentity();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [ringing, setRinging] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const notifRef = useRef<HTMLDivElement>(null);

  // Refresh notifications when identity changes or any store emits a change
  useEffect(() => {
    const refresh = () => {
      const list = getNotifications(identity);
      setNotifications(list);
    };
    refresh();
    // Load persisted read set for this user
    try {
      const raw = localStorage.getItem(`opshub_notif_read_${identity.employeeId}`);
      if (raw) setReadIds(new Set(JSON.parse(raw) as string[]));
    } catch { /* ignore */ }
    const offReq = onRequestsChanged(refresh);
    const offCRM = onCRMChanged(refresh);
    return () => { offReq(); offCRM(); };
  }, [identity]);

  const unreadCount = notifications.filter(n => n.unread && !readIds.has(n.id)).length;

  function markAllRead() {
    const allIds = new Set([...readIds, ...notifications.map(n => n.id)]);
    setReadIds(allIds);
    try { localStorage.setItem(`opshub_notif_read_${identity.employeeId}`, JSON.stringify([...allIds])); } catch { /* ignore */ }
  }

  const active = activeHref(pathname);
  const current = allItems.find((i) => i.href === active);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [freshLeads, setFreshLeads] = useState(0);

  useEffect(() => {
    setPendingRequests(pendingCount());
    return onRequestsChanged(() => setPendingRequests(pendingCount()));
  }, []);

  useEffect(() => {
    function refresh() {
      setFreshLeads(loadLeads().filter(l => l.status === "Fresh" && l.assignedToId == null).length);
    }
    refresh();
  }, []);

  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);

  useEffect(() => {
    if (!notifOpen) return;
    function handler(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [notifOpen]);

  useEffect(() => { setNotifOpen(false); }, [pathname]);

  const sidebar = (
    <aside className={cn("fixed inset-y-0 left-0 z-40 flex w-[256px] flex-col border-r border-[#DCE9E6] bg-white transition-transform dark:border-slate-800 dark:bg-[#0B1514] lg:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
      <div className="flex h-[88px] items-center justify-between px-5">
        <Link href="/" onClick={() => setOpen(false)} aria-label="B Investment home" className="rounded-lg bg-white px-1">
          <Image src="/logo-full.png" alt="B Investment for Real Estate" width={3101} height={1589} priority className="h-auto w-[148px]" />
        </Link>
        <button className="text-slate-400 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        {groups
          .map(g => ({ ...g, items: g.items.filter(it => canAccess(it, identity.employeeRole)) }))
          .filter(g => g.items.length > 0)
          .map((group) => (
          <div key={group.label} className="mt-5 first:mt-2">
            <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#82928F]">{group.label}</p>
            <div className="space-y-0.5">
              {group.items.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setOpen(false)}
                  aria-current={active === href ? "page" : undefined}
                  className={cn("flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition", active === href ? "bg-[#0B4F4B] text-white" : "text-slate-600 hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:text-slate-300 dark:hover:bg-[#133E3C]")}
                >
                  <Icon className="h-4 w-4" />
                  <span className="flex-1">{label}</span>
                  {href === "/crm/requests" && pendingRequests > 0 && (
                    <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none", active === href ? "bg-white/20 text-white" : "bg-rose-500 text-white")}>
                      {pendingRequests}
                    </span>
                  )}
                  {href === "/leads" && freshLeads > 0 && (
                    <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none", active === href ? "bg-white/20 text-white" : "bg-amber-500 text-white")}>
                      {freshLeads}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <p className="border-t border-[#DCE9E6] px-5 py-3 text-[11px] leading-4 text-slate-400 dark:border-slate-800">Demo data only. Nothing is saved or sent.</p>
    </aside>
  );

  return (
    <div className="min-h-screen bg-[#F5F8F7] text-slate-900 dark:bg-[#07100F] dark:text-slate-100">
      {sidebar}
      {open && <button aria-label="Close menu" onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" />}
      <main className="lg:pl-[256px]">
        <header className="flex h-16 items-center gap-3 border-b border-[#DCE9E6] bg-white px-4 dark:border-slate-800 dark:bg-[#0B1514] sm:px-8">
          <button onClick={() => setOpen(true)} className="text-slate-600 lg:hidden" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{current?.label ?? "B Investment"}</p>
          <div className="ml-auto flex items-center gap-1">
            <button onClick={() => setDark(!dark)} className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 transition hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:hover:bg-[#133E3C]" aria-label="Toggle dark mode">{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</button>

            {/* Bell with dropdown */}
            <div ref={notifRef} className="relative">
              <button
                onClick={() => { setNotifOpen(o => !o); setRinging(false); }}
                aria-label="Notifications"
                className="relative grid h-9 w-9 place-items-center rounded-lg text-slate-500 transition hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:hover:bg-[#133E3C]"
              >
                <Bell className={`h-4 w-4 origin-top transition-transform ${ringing ? "animate-[ring_0.5s_ease-in-out_infinite]" : ""}`} />
                {unreadCount > 0 && (
                  <span className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-0.5 text-[10px] font-bold text-white ${ringing ? "animate-bounce" : ""}`}>
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && <NotificationDropdown onClose={() => setNotifOpen(false)} notifications={notifications} unreadCount={unreadCount} readIds={readIds} onMarkAllRead={markAllRead} />}
            </div>

            <UserSwitcher />
          </div>
        </header>
        <div className="p-4 sm:p-6">
          {current && !canAccess(current, identity.employeeRole) ? (
            <div className="mx-auto mt-16 max-w-md rounded-2xl border border-[#DCE9E6] bg-white p-10 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-900/20">
                <Shield className="h-6 w-6 text-rose-500" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Access restricted</h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Your role ({identity.employeeRole}) does not have permission to view this page.
              </p>
              <Link href="/" className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#0B4F4B] px-4 py-2 text-sm font-medium text-white hover:bg-[#093E3B]">
                Back to Home
              </Link>
            </div>
          ) : children}
        </div>
      </main>
    </div>
  );
}

// ── App shell ─────────────────────────────────────────────────────────────────
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <IdentityProvider>
      <AppShellInner>{children}</AppShellInner>
    </IdentityProvider>
  );
}
