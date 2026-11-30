"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BarChart3, Bell, CalendarDays, Check, CheckSquare, ClipboardCheck, Clock3, ChevronDown, FileText, GitMerge, History, LayoutDashboard, ListChecks, Megaphone, Menu, MessageSquare, Mic, MicOff, Moon, Package, Paperclip, Receipt, Settings2, Shield, SmilePlus, Sun, UserRound, Users, X, Briefcase } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { onRequestsChanged, pendingCount } from "@/lib/requests-store";
import { loadLeads, assignLead, type Lead } from "@/lib/leads-store";
import { getActiveAsk, onLeadAsksChanged, type LeadAsk, type LeadAskResponse } from "@/lib/lead-ask-store";
import { IdentityProvider, useIdentity, saveIdentity } from "@/components/identity-context";
import { loadEmployees, clearSession, type Employee } from "@/lib/employees-store";
import { getNotifications, type AppNotification } from "@/lib/notifications";
import { onHolidayNoticesChanged } from "@/lib/work-schedule";
import { LeadAskPopup } from "@/components/lead-ask-popup";
import { onCRMChanged } from "@/lib/crm-store";
import {
  getUnreadCount as getChatUnread, onChatChanged,
  loadConversations, loadMessages, sendMessage, markConversationRead,
  createDirectConversation, getConversationUnread, convDisplayName,
  type Conversation, type ChatMessage, type ChatMember, type ChatAttachment,
} from "@/lib/chat-store";
import { nameInitials, avatarBg } from "@/lib/format";

// Role visibility — "*" = everyone with any role
type NavItem = { href: string; label: string; icon: typeof LayoutDashboard; roles: readonly string[] | "*" };
const ALL_SALES: readonly string[] = ["CEO / Owner", "Sales Manager", "Broker", "Marketeer"];
const MANAGEMENT: readonly string[] = ["CEO / Owner", "Sales Manager"];
const ADMIN_ONLY: readonly string[] = ["CEO / Owner", "Operations Admin"];
const FINANCE_ONLY: readonly string[] = ["CEO / Owner", "Finance"];
const HR_ROLES: readonly string[] = ["CEO / Owner", "Operations Admin"];

const groups: { label: string; items: NavItem[] }[] = [
  {
    label: "My work",
    items: [
      { href: "/", label: "Home", icon: LayoutDashboard, roles: "*" },
      { href: "/chat", label: "Chats", icon: MessageSquare, roles: "*" },
    ],
  },
  {
    label: "HR",
    items: [
      { href: "/requests/excuse", label: "HR & Attendance", icon: Clock3, roles: "*" },
      { href: "/office-supplies", label: "Office Supplies", icon: Package, roles: "*" },
      { href: "/profile", label: "My Profile", icon: UserRound, roles: "*" },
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
      { href: "/hr", label: "HR", icon: Briefcase, roles: HR_ROLES },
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
const FULL_ACCESS_ROLES = new Set(["CEO / Owner", "Sales Manager", "Operations Admin", "Finance"]);

function UserSwitcher() {
  const identity = useIdentity();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const canSwitch = FULL_ACCESS_ROLES.has(identity.employeeRole);

  useEffect(() => {
    if (canSwitch) setEmployees(loadEmployees().filter(e => e.status !== "Inactive"));
  }, [canSwitch]);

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

  function signOut() {
    clearSession();
    setOpen(false);
    router.replace("/login");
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
        <div className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-[#DCE9E6] bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 flex flex-col max-h-[80vh]">
          {canSwitch && (
            <>
              <div className="border-b border-[#DCE9E6] px-4 py-2.5 dark:border-slate-700 shrink-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Switch user (simulation)</p>
              </div>
              <ul className="overflow-y-auto py-1 flex-1">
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
            </>
          )}
          <div className="p-1.5 shrink-0">
            <button
              onClick={signOut}
              className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-rose-600 transition hover:bg-rose-50 dark:hover:bg-rose-900/20"
            >
              <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h6a2 2 0 012 2v1" />
              </svg>
              Sign out
            </button>
          </div>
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
    const offHoliday = onHolidayNoticesChanged(refresh);
    return () => { offReq(); offCRM(); offHoliday(); };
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
  const [chatUnread, setChatUnread] = useState(0);
  const [readyAsk, setReadyAsk] = useState<LeadAsk | null>(null);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignAgent, setAssignAgent] = useState<LeadAskResponse | null>(null);
  const [assignLeadIds, setAssignLeadIds] = useState<Set<string>>(new Set());
  const [unassignedLeads, setUnassignedLeads] = useState<Lead[]>([]);
  const [leadSearch, setLeadSearch] = useState("");
  const [leadFilterUnassigned, setLeadFilterUnassigned] = useState(false);

  const IS_MANAGER = ["CEO / Owner", "Sales Manager", "Operations Admin", "Finance"].includes(identity.employeeRole);

  useEffect(() => {
    setPendingRequests(pendingCount());
    return onRequestsChanged(() => setPendingRequests(pendingCount()));
  }, []);

  useEffect(() => {
    function refresh() { setChatUnread(getChatUnread(identity.employeeId)); }
    refresh();
    return onChatChanged(refresh);
  }, [identity.employeeId]);

  useEffect(() => {
    function refresh() {
      setFreshLeads(loadLeads().filter(l => l.status === "Fresh" && l.assignedToId == null).length);
    }
    refresh();
  }, []);

  // Show banner to managers when any agent has responded "ready" to an active Lead Ask
  useEffect(() => {
    function refresh() {
      if (!IS_MANAGER) { setReadyAsk(null); return; }
      const ask = getActiveAsk();
      const hasReady = ask && !ask.closed && ask.responses.some(r => r.answer === "ready");
      setReadyAsk(hasReady ? ask : null);
    }
    refresh();
    const u1 = onLeadAsksChanged(refresh);
    return () => { u1(); };
  }, [IS_MANAGER]);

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

  // Escape closes any shell-level overlay (notification panel, assign modal)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (notifOpen) { setNotifOpen(false); return; }
      if (showAssignModal) { setShowAssignModal(false); return; }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [showAssignModal]);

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
                  onClick={() => {
                    setOpen(false);
                    // Dispatch a workspace-reset event so the target workspace
                    // returns to its list/dashboard view when the nav link is clicked
                    // while already on that page (Next.js soft nav doesn't remount).
                    if (typeof window !== "undefined") {
                      window.dispatchEvent(new CustomEvent(`workspace:reset:${href}`));
                    }
                  }}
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
                  {href === "/chat" && chatUnread > 0 && (
                    <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none", active === href ? "bg-white/20 text-white" : "bg-[#0B4F4B] text-white")}>
                      {chatUnread > 9 ? "9+" : chatUnread}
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
      <LeadAskPopup />

      {/* ── Lead Ask ready-agents banner (managers only) ── */}
      {readyAsk && !showAssignModal && (
        <div className="fixed bottom-5 right-5 z-[150] flex items-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-3.5 shadow-xl dark:border-emerald-700/50 dark:bg-emerald-900/20 max-w-sm">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-500">
            <Megaphone className="h-4 w-4 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-emerald-800 dark:text-emerald-200">
              {readyAsk.responses.filter(r => r.answer === "ready").length} agent{readyAsk.responses.filter(r => r.answer === "ready").length !== 1 ? "s" : ""} ready for leads
            </p>
            <p className="text-xs text-emerald-600 dark:text-emerald-400 truncate">
              {readyAsk.responses.filter(r => r.answer === "ready").map(r => r.employeeName).join(", ")}
            </p>
          </div>
          <button
            onClick={() => {
              setUnassignedLeads(loadLeads().sort((a,b) => (a.assignedToId ? 1 : 0) - (b.assignedToId ? 1 : 0)));
              setAssignLeadIds(new Set());
              setLeadSearch("");
              setLeadFilterUnassigned(true);
              const ready = readyAsk.responses.filter(r => r.answer === "ready");
              setAssignAgent(ready.length === 1 ? ready[0] : null);
              setShowAssignModal(true);
            }}
            className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 transition"
          >
            Assign →
          </button>
          <button onClick={() => setReadyAsk(null)} className="shrink-0 text-emerald-400 hover:text-emerald-600">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ── Quick assign modal (opened from banner) ── */}
      {showAssignModal && readyAsk && (() => {
        const readyAgents = readyAsk.responses.filter(r => r.answer === "ready");
        const filteredLeads = unassignedLeads.filter(l => {
          if (leadFilterUnassigned && l.assignedToId) return false;
          // hide leads already assigned to the selected agent
          if (assignAgent && l.assignedToId === assignAgent.employeeId) return false;
          if (!leadSearch) return true;
          return l.clientName.toLowerCase().includes(leadSearch.toLowerCase()) || l.clientNumber.includes(leadSearch);
        });
        const unassignedCount = unassignedLeads.filter(l => !l.assignedToId && (!assignAgent || l.assignedToId !== assignAgent.employeeId)).length;
        const allSelected = filteredLeads.length > 0 && filteredLeads.every(l => assignLeadIds.has(l.id));
        function doAssign() {
          if (!assignAgent || assignLeadIds.size === 0) return;
          assignLeadIds.forEach(lid => {
            assignLead(lid, assignAgent.employeeId, assignAgent.employeeName, identity.employeeId, identity.employeeName, true);
          });
          setAssignLeadIds(new Set());
          setUnassignedLeads(loadLeads().sort((a,b) => (a.assignedToId ? 1 : 0) - (b.assignedToId ? 1 : 0)));
        }
        return (
          <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl dark:bg-slate-900 overflow-hidden">
              {/* Header */}
              <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-r from-[#0B4F4B] to-[#063C39] px-5 py-4">
                <Megaphone className="h-4 w-4 text-[#8FD4C6]" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#8FD4C6]">Lead Ask · Assign</p>
                  <p className="text-sm font-bold text-white truncate">{readyAsk.message}</p>
                </div>
                <button onClick={() => setShowAssignModal(false)} className="text-white/50 hover:text-white"><X className="h-4 w-4" /></button>
              </div>

              {/* Agent picker */}
              <div className="border-b border-slate-100 dark:border-slate-800 px-5 py-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-400">Ready agents</p>
                <div className="flex flex-wrap gap-2">
                  {readyAgents.map(r => (
                    <button key={r.employeeId}
                      onClick={() => { setAssignAgent(r); setAssignLeadIds(new Set()); }}
                      className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition",
                        assignAgent?.employeeId === r.employeeId
                          ? "border-emerald-500 bg-emerald-500 text-white"
                          : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300"
                      )}>
                      <Check className={cn("h-3 w-3", assignAgent?.employeeId === r.employeeId ? "opacity-100" : "opacity-0")} />
                      {r.employeeName}
                    </button>
                  ))}
                </div>
              </div>

              {/* Lead list — prompt to select agent when multiple are ready */}
              {!assignAgent && readyAgents.length > 1 && (
                <div className="border-t border-slate-100 dark:border-slate-800 px-5 py-6 text-center">
                  <Megaphone className="mx-auto mb-2 h-5 w-5 text-slate-300" />
                  <p className="text-sm text-slate-400">Select an agent above to pick leads</p>
                </div>
              )}
              {assignAgent && (
                <div className="flex flex-col" style={{maxHeight: "280px"}}>
                  {/* Filter toggle + search */}
                  <div className="border-b border-slate-100 dark:border-slate-800 px-5 pt-2 pb-2 space-y-2">
                    {/* Toggle pills */}
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => { setLeadFilterUnassigned(false); setAssignLeadIds(new Set()); }}
                        className={cn("rounded-full px-3 py-1 text-[11px] font-semibold transition", !leadFilterUnassigned ? "bg-[#0B4F4B] text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400")}
                      >
                        All leads ({unassignedLeads.length})
                      </button>
                      <button
                        onClick={() => { setLeadFilterUnassigned(true); setAssignLeadIds(new Set()); }}
                        className={cn("rounded-full px-3 py-1 text-[11px] font-semibold transition", leadFilterUnassigned ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400")}
                      >
                        Unassigned ({unassignedCount})
                      </button>
                    </div>
                    {/* Search row */}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Search by name or phone…"
                        value={leadSearch}
                        onChange={e => setLeadSearch(e.target.value)}
                        className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 outline-none focus:border-[#0B4F4B]"
                      />
                      <button onClick={() => {
                        const next = new Set(assignLeadIds);
                        if (allSelected) filteredLeads.forEach(l => next.delete(l.id));
                        else filteredLeads.forEach(l => next.add(l.id));
                        setAssignLeadIds(next);
                      }} className="shrink-0 text-[11px] font-semibold text-[#0B4F4B] dark:text-[#8FD4C6] hover:underline whitespace-nowrap">
                        {allSelected ? "Deselect all" : "Select all"}
                      </button>
                    </div>
                  </div>
                  {/* Scrollable list */}
                  <div className="overflow-y-auto flex-1 px-3 py-2">
                    {filteredLeads.length === 0 ? (
                      <p className="py-6 text-center text-sm text-slate-400">No leads found</p>
                    ) : (
                      <div className="space-y-0.5">
                        {filteredLeads.map(l => (
                          <label key={l.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                            <input type="checkbox" className="h-4 w-4 rounded border-slate-300 accent-[#0B4F4B]"
                              checked={assignLeadIds.has(l.id)}
                              onChange={e => {
                                const next = new Set(assignLeadIds);
                                if (e.target.checked) next.add(l.id); else next.delete(l.id);
                                setAssignLeadIds(next);
                              }} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{l.clientName}</p>
                              <p className="truncate text-xs text-slate-400">
                                {l.clientNumber} · {l.interestType}
                                {l.assignedToName ? <span className="ml-1 text-amber-500">· {l.assignedToName}</span> : <span className="ml-1 text-emerald-500">· Unassigned</span>}
                              </p>
                            </div>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Footer */}
              <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 px-5 py-3">
                <button onClick={() => setShowAssignModal(false)} className="text-sm text-slate-400 hover:text-slate-600">Cancel</button>
                <button
                  onClick={doAssign}
                  disabled={!assignAgent || assignLeadIds.size === 0}
                  className="rounded-lg bg-[#0B4F4B] px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-[#063C39] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Assign {assignLeadIds.size > 0 ? `${assignLeadIds.size} lead${assignLeadIds.size !== 1 ? "s" : ""}` : "leads"} →
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      <FloatingChat />
    </div>
  );
}

// ── Floating chat widget ──────────────────────────────────────────────────────
function FloatingChat() {
  const pathname = usePathname();
  const identity = useIdentity();
  const me: ChatMember = { id: identity.employeeId, name: identity.employeeName };
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [pendingAttach, setPendingAttach] = useState<ChatAttachment | null>(null);
  const [attachErr, setAttachErr] = useState("");
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [showEmoji, setShowEmoji] = useState(false);
  const [unread, setUnread] = useState(0);
  const [showNewDM, setShowNewDM] = useState(false);
  const [dmSearch, setDmSearch] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const activeIdRef = useRef<string | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);

  // Keep ref in sync so the event-driven refresh always reads the latest activeId
  useEffect(() => { activeIdRef.current = activeId; }, [activeId]);

  function refresh() {
    const all = loadConversations().filter(c => c.members.some(m => m.id === me.id));
    all.sort((a, b) => (b.lastMessageAt ?? b.createdAt).localeCompare(a.lastMessageAt ?? a.createdAt));
    setConvs(all);
    setUnread(getChatUnread(me.id));
    const cur = activeIdRef.current;
    if (cur) setMessages(loadMessages(cur));
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { refresh(); }, [identity.employeeId]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onChatChanged(refresh), [identity.employeeId]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!activeId) return;
    const msgs = loadMessages(activeId);
    setMessages(msgs);
    markConversationRead(activeId, me.id);
    setUnread(getChatUnread(me.id));
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "instant" }), 30);
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    function handler(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  // Escape closes panel
  useEffect(() => {
    if (!open) return;
    function handler(e: KeyboardEvent) {
      if (e.key === "Escape") { if (activeId) setActiveId(null); else setOpen(false); }
    }
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, activeId]);

  const activeConv = convs.find(c => c.id === activeId) ?? null;

  function handleSend() {
    if ((!draft.trim() && !pendingAttach) || !activeId) return;
    sendMessage(activeId, me, draft, pendingAttach ?? undefined);
    setDraft("");
    setPendingAttach(null);
    setAttachErr("");
    setMessages(loadMessages(activeId));
    inputRef.current?.focus();
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setAttachErr(`File too large (max 2 MB)`);
      return;
    }
    setAttachErr("");
    const reader = new FileReader();
    reader.onload = () => setPendingAttach({ name: file.name, type: file.type, size: file.size, data: reader.result as string });
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mr.ondataavailable = e => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      mr.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mr.mimeType || "audio/webm" });
        const reader = new FileReader();
        reader.onload = () => {
          const dur = recSeconds;
          const fmtD = (s: number) => `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;
          setPendingAttach({ name: `Voice note (${fmtD(dur)})`, type: blob.type, size: blob.size, data: reader.result as string });
        };
        reader.readAsDataURL(blob);
      };
      mr.start();
      mediaRecRef.current = mr;
      setRecording(true);
      setRecSeconds(0);
      recTimerRef.current = window.setInterval(() => setRecSeconds(s => s + 1), 1000);
    } catch { setAttachErr("Microphone access denied."); }
  }

  function stopRecording() {
    if (!mediaRecRef.current || !recording) return;
    if (recTimerRef.current) { window.clearInterval(recTimerRef.current); recTimerRef.current = null; }
    mediaRecRef.current.stop();
    setRecording(false);
  }

  function cancelRecording() {
    if (!mediaRecRef.current || !recording) return;
    if (recTimerRef.current) { window.clearInterval(recTimerRef.current); recTimerRef.current = null; }
    mediaRecRef.current.ondataavailable = null;
    mediaRecRef.current.onstop = null;
    mediaRecRef.current.stop();
    audioChunksRef.current = [];
    setRecording(false);
    setRecSeconds(0);
  }

  function handleKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  }

  function openConv(id: string) {
    setActiveId(id);
    setShowNewDM(false);
  }

  const allEmployees = loadEmployees().filter(e => e.id !== me.id && e.status === "Active");
  const filteredEmployees = allEmployees.filter(e => e.name.toLowerCase().includes(dmSearch.toLowerCase()));

  function startDM(emp: { id: string; name: string }) {
    const conv = createDirectConversation(me, { id: emp.id, name: emp.name });
    setShowNewDM(false);
    setDmSearch("");
    openConv(conv.id);
  }

  function fmtShort(iso: string) {
    const d = new Date(iso);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
    return d.toLocaleDateString("en", { month: "short", day: "numeric" });
  }

  if (pathname === "/chat") return null;

  return (
    <div ref={panelRef} className="fixed bottom-6 right-6 z-[180] flex flex-col items-end gap-3">
      {/* Panel */}
      {open && (
        <div className="w-[360px] rounded-2xl border border-[#DCE9E6] bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900 overflow-hidden flex flex-col"
          style={{ height: "480px" }}>

          {/* Panel header */}
          <div className="flex items-center gap-2 border-b border-[#DCE9E6] dark:border-slate-700 bg-[#0B4F4B] px-4 py-3">
            {activeConv ? (
              <>
                <button onClick={() => setActiveId(null)} className="rounded-lg p-1 text-white/70 hover:text-white hover:bg-white/10 transition">
                  <ChevronDown className="h-4 w-4 rotate-90" />
                </button>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white truncate">{convDisplayName(activeConv, me.id)}</p>
                  <p className="text-[10px] text-white/60">{activeConv.kind === "group" ? `${activeConv.members.length} members` : "Direct message"}</p>
                </div>
              </>
            ) : showNewDM ? (
              <>
                <button onClick={() => setShowNewDM(false)} className="rounded-lg p-1 text-white/70 hover:text-white hover:bg-white/10 transition">
                  <ChevronDown className="h-4 w-4 rotate-90" />
                </button>
                <p className="flex-1 text-sm font-bold text-white">New Message</p>
              </>
            ) : (
              <>
                <MessageSquare className="h-4 w-4 text-white/70" />
                <p className="flex-1 text-sm font-bold text-white">Chats</p>
                <button onClick={() => setShowNewDM(true)} title="New message"
                  className="rounded-lg p-1 text-white/70 hover:text-white hover:bg-white/10 transition">
                  <Users className="h-4 w-4" />
                </button>
              </>
            )}
            <button onClick={() => { setOpen(false); setActiveId(null); setShowNewDM(false); }}
              className="rounded-lg p-1 text-white/70 hover:text-white hover:bg-white/10 transition ml-1">
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* New DM search */}
          {!activeConv && showNewDM && (
            <div className="flex flex-col flex-1 overflow-hidden">
              <div className="p-3 border-b border-[#DCE9E6] dark:border-slate-700">
                <input autoFocus value={dmSearch} onChange={e => setDmSearch(e.target.value)}
                  placeholder="Search employees…"
                  className="w-full rounded-xl border border-[#DCE9E6] bg-slate-50 px-3 py-2 text-sm placeholder:text-slate-400 focus:border-[#0B4F4B] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </div>
              <div className="flex-1 overflow-y-auto">
                {filteredEmployees.map(e => (
                  <button key={e.id} onClick={() => startDM(e)}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                    <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarBg(e.name)}`}>
                      {nameInitials(e.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{e.name}</p>
                      <p className="text-[10px] text-slate-400 truncate">{e.role}</p>
                    </div>
                  </button>
                ))}
                {filteredEmployees.length === 0 && <p className="py-8 text-center text-xs text-slate-400">No employees found</p>}
              </div>
            </div>
          )}

          {/* Conversation list */}
          {!activeConv && !showNewDM && (
            <div className="flex-1 overflow-y-auto">
              {convs.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 h-full text-center px-6">
                  <MessageSquare className="h-7 w-7 text-slate-200 dark:text-slate-700" />
                  <p className="text-xs text-slate-400">No conversations yet.<br />Start a chat or open the full <button onClick={() => { setOpen(false); router.push("/chat"); }} className="text-[#0B4F4B] dark:text-[#8FD4C6] font-semibold hover:underline">Chats page</button>.</p>
                </div>
              ) : (
                convs.map(c => {
                  const name = convDisplayName(c, me.id);
                  const unreadCount = getConversationUnread(c.id, me.id);
                  return (
                    <button key={c.id} onClick={() => openConv(c.id)}
                      className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition border-b border-[#DCE9E6]/50 dark:border-slate-800/50 last:border-0">
                      {c.kind === "direct"
                        ? <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarBg(name)}`}>{nameInitials(name)}</span>
                        : <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0B4F4B]/10 text-[#0B4F4B] dark:bg-[#8FD4C6]/10 dark:text-[#8FD4C6]"><MessageSquare className="h-3.5 w-3.5" /></span>
                      }
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between">
                          <p className={`truncate text-sm ${unreadCount > 0 ? "font-bold text-slate-900 dark:text-white" : "font-medium text-slate-700 dark:text-slate-200"}`}>{name}</p>
                          {c.lastMessageAt && <span className="shrink-0 text-[10px] text-slate-400 ml-1">{fmtShort(c.lastMessageAt)}</span>}
                        </div>
                        <p className={`truncate text-xs mt-0.5 ${unreadCount > 0 ? "font-semibold text-slate-700 dark:text-slate-200" : "text-slate-400"}`}>
                          {c.lastMessageText
                            ? (c.lastMessageSenderId === me.id ? `You: ${c.lastMessageText}` : c.lastMessageText)
                            : <span className="italic">No messages yet</span>}
                        </p>
                      </div>
                      {unreadCount > 0 && (
                        <span className="shrink-0 rounded-full bg-[#0B4F4B] text-white text-[10px] font-bold px-1.5 py-0.5 min-w-[18px] text-center">
                          {unreadCount > 9 ? "9+" : unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          )}

          {/* Active chat */}
          {activeConv && (
            <>
              <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
                {messages.length === 0 && (
                  <div className="flex flex-col items-center justify-center h-full gap-2 text-center">
                    <p className="text-xs text-slate-400">No messages yet. Say hello!</p>
                  </div>
                )}
                {messages.map((msg, i) => {
                  const isMe = msg.senderId === me.id;
                  const prev = messages[i - 1];
                  const grouped = prev && prev.senderId === msg.senderId &&
                    new Date(msg.sentAt).getTime() - new Date(prev.sentAt).getTime() < 300000;
                  return (
                    <div key={msg.id} className={`flex ${isMe ? "justify-end" : "justify-start"} ${grouped ? "mt-0.5" : "mt-2"}`}>
                      {!isMe && !grouped && (
                        <span className={`mr-1.5 mt-auto inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${avatarBg(msg.senderName)}`}>
                          {nameInitials(msg.senderName)}
                        </span>
                      )}
                      {!isMe && grouped && <span className="mr-1.5 w-6 shrink-0" />}
                      <div className={`max-w-[75%] flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                        {!isMe && !grouped && <span className="mb-0.5 text-[10px] font-semibold text-slate-400 ml-0.5">{msg.senderName}</span>}
                        <div className={`rounded-2xl px-3 py-1.5 text-sm leading-relaxed ${isMe ? "rounded-tr-sm bg-[#0B4F4B] text-white" : "rounded-tl-sm bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white"}`}>
                          {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
                          {msg.attachment && (
                            msg.attachment.type.startsWith("image/")
                              // eslint-disable-next-line @next/next/no-img-element
                              ? <a href={msg.attachment.data} download={msg.attachment.name} target="_blank" rel="noreferrer" className="mt-1 block"><img src={msg.attachment.data} alt={msg.attachment.name} className="max-w-[180px] rounded-xl" /></a>
                              : <a href={msg.attachment.data} download={msg.attachment.name} className={`mt-1 flex items-center gap-2 rounded-xl px-2.5 py-1.5 transition ${isMe ? "bg-white/15 hover:bg-white/25" : "bg-slate-200/70 dark:bg-slate-700 hover:bg-slate-200"}`}>
                                  <FileText className={`h-4 w-4 shrink-0 ${isMe ? "text-white" : "text-[#0B4F4B] dark:text-[#8FD4C6]"}`} />
                                  <div className="min-w-0"><p className={`truncate text-xs font-semibold ${isMe ? "text-white" : "text-slate-800 dark:text-slate-100"}`}>{msg.attachment.name}</p></div>
                                </a>
                          )}
                          <p className={`text-[10px] mt-0.5 ${isMe ? "text-white/50 text-right" : "text-slate-400"}`}>
                            {new Date(msg.sentAt).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" })}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>
              {/* Input — Teams style */}
              <div className="border-t border-[#DCE9E6] dark:border-slate-700 bg-white dark:bg-slate-900">
                {/* Pending attachment */}
                {pendingAttach && !recording && (
                  <div className="flex items-center gap-2 border-b border-[#DCE9E6] dark:border-slate-700 px-3 py-2">
                    {pendingAttach.type.startsWith("audio/")
                      ? <Mic className="h-4 w-4 shrink-0 text-[#0B4F4B] dark:text-[#8FD4C6]" />
                      : pendingAttach.type.startsWith("image/")
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={pendingAttach.data} alt={pendingAttach.name} className="h-7 w-7 rounded-lg object-cover shrink-0" />
                        : <FileText className="h-4 w-4 shrink-0 text-[#0B4F4B] dark:text-[#8FD4C6]" />
                    }
                    <p className="flex-1 truncate text-xs font-medium text-slate-700 dark:text-slate-200">{pendingAttach.name}</p>
                    <button onClick={() => setPendingAttach(null)} className="text-slate-400 hover:text-rose-500"><X className="h-3.5 w-3.5" /></button>
                  </div>
                )}
                {attachErr && <p className="text-[10px] text-rose-500 px-3 pt-1">{attachErr}</p>}
                {/* Emoji picker mini */}
                {showEmoji && !recording && (
                  <div className="border-b border-[#DCE9E6] dark:border-slate-700 px-2 py-2 flex flex-wrap gap-0.5 max-h-24 overflow-y-auto">
                    {["😀","😂","😊","🥰","😎","🤔","😅","😭","🤗","🤩","👍","👎","👋","🙌","👏","❤️","🔥","✅","⚠️","🎯","💡","📎","🗂️","📊","✏️","🚀","🎉","💬","📧","⏰","🔔","💪","🤝","😤","😮","🤣","😇","🥳","😬","🫡"].map(e => (
                      <button key={e} onClick={() => { setDraft(d => d + e); setShowEmoji(false); inputRef.current?.focus(); }}
                        className="rounded p-1 text-base hover:bg-slate-100 dark:hover:bg-slate-800 transition leading-none">
                        {e}
                      </button>
                    ))}
                  </div>
                )}
                {/* Text area */}
                {recording ? (
                  <div className="flex items-center gap-2 px-3 py-2.5">
                    <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
                    <span className="flex-1 text-sm font-semibold text-rose-500">
                      {String(Math.floor(recSeconds/60)).padStart(2,"0")}:{String(recSeconds%60).padStart(2,"0")}
                    </span>
                    <button onClick={cancelRecording} className="rounded-lg p-1 text-slate-400 hover:text-rose-500 transition" title="Cancel"><MicOff className="h-4 w-4" /></button>
                    <button onClick={stopRecording} className="flex items-center gap-1 rounded-xl bg-[#0B4F4B] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#063C39] transition"><Check className="h-3 w-3" /> Done</button>
                  </div>
                ) : (
                  <textarea ref={inputRef} value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={handleKey}
                    placeholder={`Message ${convDisplayName(activeConv, me.id)}…`}
                    rows={1}
                    className="w-full resize-none bg-transparent px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white max-h-20 overflow-y-auto"
                    onInput={e => { const t = e.currentTarget; t.style.height = "auto"; t.style.height = `${Math.min(t.scrollHeight, 80)}px`; }}
                  />
                )}
                {/* Toolbar */}
                <div className="flex items-center gap-0.5 border-t border-[#DCE9E6]/60 dark:border-slate-700/60 px-2 py-1.5">
                  <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileChange} />
                  <button onClick={() => { setShowEmoji(v => !v); }} title="Emoji" className={`rounded-lg p-1.5 transition ${showEmoji ? "bg-[#0B4F4B]/10 text-[#0B4F4B] dark:text-[#8FD4C6]" : "text-slate-400 hover:text-[#0B4F4B] dark:hover:text-[#8FD4C6]"}`}><SmilePlus className="h-4 w-4" /></button>
                  <button onClick={() => fileInputRef.current?.click()} title="Attach" className="rounded-lg p-1.5 text-slate-400 hover:text-[#0B4F4B] dark:hover:text-[#8FD4C6] transition"><Paperclip className="h-4 w-4" /></button>
                  <button onClick={recording ? stopRecording : startRecording} title={recording ? "Stop recording" : "Voice note"}
                    className={`rounded-lg p-1.5 transition ${recording ? "text-rose-500" : "text-slate-400 hover:text-rose-500"}`}>
                    <Mic className="h-4 w-4" />
                  </button>
                  <div className="flex-1" />
                  <button onClick={handleSend} disabled={!draft.trim() && !pendingAttach && !recording}
                    className="flex items-center gap-1.5 rounded-xl bg-[#0B4F4B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#063C39] transition disabled:opacity-30">
                    Send <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Footer link to full page */}
          {!activeConv && !showNewDM && (
            <div className="border-t border-[#DCE9E6] dark:border-slate-700 px-4 py-2 text-center">
              <button onClick={() => { setOpen(false); router.push("/chat"); }}
                className="text-xs font-semibold text-[#0B4F4B] dark:text-[#8FD4C6] hover:underline">
                Open full Chats page →
              </button>
            </div>
          )}
        </div>
      )}

      {/* Floating button */}
      <button
        onClick={() => { setOpen(o => !o); if (!open) { setActiveId(null); setShowNewDM(false); } }}
        className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[#0B4F4B] text-white shadow-lg transition hover:bg-[#063C39] hover:scale-105 active:scale-95"
        aria-label="Open chats"
      >
        {open
          ? <X className="h-6 w-6" />
          : <MessageSquare className="h-6 w-6" />
        }
        {!open && unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white ring-2 ring-white dark:ring-slate-900">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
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
