import {
  Bell, BarChart3, Briefcase, CalendarDays, CircleCheckBig, Clock3, Contact, FileText, GitMerge,
  Handshake, History, House, ListChecks, Megaphone, Menu, MessageSquare, Package, Receipt, Settings2,
  SlidersHorizontal, Target, UserRound, Users, type LucideIcon,
} from "lucide-react";
import type { NavIconName } from "@/lib/nav-config";

export const NAV_ICONS: Record<NavIconName, LucideIcon> = {
  home: House,
  attendance: Clock3,
  requests: FileText,
  chat: MessageSquare,
  supplies: Package,
  profile: UserRound,
  tasks: ListChecks,
  leads: Contact,
  "client-requests": Users,
  meetings: CalendarDays,
  history: History,
  deals: Handshake,
  performance: BarChart3,
  pipeline: GitMerge,
  approvals: CircleCheckBig,
  targets: Target,
  hr: Briefcase,
  finance: Receipt,
  admin: Settings2,
  "task-rules": SlidersHorizontal,
  notifications: Bell,
  announcements: Megaphone,
  more: Menu,
};
