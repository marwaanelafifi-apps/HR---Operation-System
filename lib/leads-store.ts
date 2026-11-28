// Leads CRM — unified lead capture, assignment, action tracking, and pipeline
import { employees } from "@/lib/mock-data";

// ── Types ─────────────────────────────────────────────────────────────────────
export type LeadTeam   = "Marketing Organic" | "Marketing Campaigns";
export type LeadStatus = "Fresh" | "New" | "Contacted" | "Qualified" | "Disqualified" | "Won";
export type LeadSource =
  | "Facebook Ad" | "Instagram Ad" | "TikTok" | "Snapchat"
  | "WhatsApp Campaign" | "Walk-in" | "Referral" | "Previous Client" | "Cold Call"
  | "Exhibition / Event" | "Other";
export type LeadInterestType =
  | "Residential" | "Commercial" | "Administrative - Clinic"
  | "Service Hotel Apartment" | "Not Specified";
export type LeadActionType =
  | "No Answer" | "No Answer At All" | "Follow up"
  | "Follow up to meeting" | "Rotation Fresh Leads" | "Meeting";

// ── Interfaces ────────────────────────────────────────────────────────────────
export interface LeadNote {
  id: string;
  leadId: string;
  comment: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
}

export interface StageChange {
  id: string;
  leadId: string;
  fromStatus: LeadStatus;
  toStatus: LeadStatus;
  changedById: string;
  changedByName: string;
  changedAt: string;
}

export interface ActionReply {
  id: string;
  comment: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
}

export interface LeadAction {
  id: string;
  leadId: string;
  actionType: LeadActionType;
  stageDate: string;        // ISO datetime for next action
  answered: boolean;
  comment: string;
  replies: ActionReply[];
  createdById: string;
  createdByName: string;
  createdAt: string;
}

export interface Lead {
  id: string;
  // client info
  clientName: string;
  clientNumber: string;
  interestType: LeadInterestType;
  interestDetails: string;
  budget: string;
  unitType?: string;
  project?: string;
  // source & channel
  source: LeadSource | "";
  channel: LeadTeam;
  // marketing attribution
  submittedById: string;
  submittedByName: string;
  marketingTeamMember?: string;
  // assignment chain
  assignedToId?: string;
  assignedToName?: string;
  assignedById?: string;
  assignedByName?: string;
  assignedAt?: string;
  assignmentUrgent?: boolean;  // true when assigned via Lead Ask flow
  assignmentViewed?: boolean;  // true once broker has opened the lead detail (lifts block but highlight stays)
  // CRM state
  status: LeadStatus;
  starRating: number;        // 0-5
  leadDate: string;          // YYYY-MM-DD
  notes: string;
  // system
  lastActionType?: LeadActionType;
  lastActionDate?: string;
  nextActionDate?: string;
  createdAt: string;
}

export interface LeadsIdentity {
  employeeId: string;
  employeeName: string;
  employeeRole: string;
  team: LeadTeam;
  isFullAccess: boolean;
  isManager: boolean;
  isMarketing: boolean;
  isSales: boolean;
}

// ── Constants ─────────────────────────────────────────────────────────────────
const LEADS_EV          = "opshub_leads_changed";
const LEADS_KEY         = "opshub_leads";
const ACTIONS_KEY       = "opshub_lead_actions";
const NOTES_KEY         = "opshub_lead_notes";
const STAGE_CHANGES_KEY = "opshub_lead_stage_changes";
const IDENTITY_KEY      = "opshub_leads_identity";

const FULL_ACCESS_ROLES = new Set([
  "CEO / Owner", "Sales Manager", "Operations Admin", "Finance",
]);
const MANAGER_ROLES = new Set(["CEO / Owner", "Sales Manager"]);
const MARKETING_ROLES = new Set(["Marketeer"]);
const SALES_ROLES = new Set(["Broker"]);

export function isFullAccessRole(role: string) { return FULL_ACCESS_ROLES.has(role); }
export function isManagerRole(role: string) { return MANAGER_ROLES.has(role); }
export function isMarketingRole(role: string) { return MARKETING_ROLES.has(role); }
export function isSalesRole(role: string) { return SALES_ROLES.has(role); }

export const LEAD_SOURCES: LeadSource[] = [
  "Facebook Ad", "Instagram Ad", "TikTok", "Snapchat",
  "WhatsApp Campaign", "Walk-in", "Referral", "Previous Client", "Cold Call",
  "Exhibition / Event", "Other",
];
export const LEAD_INTEREST_TYPES: LeadInterestType[] = [
  "Residential", "Commercial", "Administrative - Clinic",
  "Service Hotel Apartment", "Not Specified",
];
export const LEAD_STATUSES: LeadStatus[] = ["Fresh", "New", "Contacted", "Qualified", "Disqualified", "Won"];
export const LEAD_ACTION_TYPES: LeadActionType[] = [
  "No Answer", "No Answer At All", "Follow up",
  "Follow up to meeting", "Rotation Fresh Leads", "Meeting",
];

export const STATUS_COLORS: Record<LeadStatus, string> = {
  Fresh:         "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300",
  New:           "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
  Contacted:     "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  Qualified:     "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  Disqualified:  "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  Won:           "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
};

export const ACTION_COLORS: Record<LeadActionType, string> = {
  "No Answer":           "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
  "No Answer At All":    "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400",
  "Follow up":           "bg-sky-50 text-sky-600 dark:bg-sky-900/30 dark:text-sky-400",
  "Follow up to meeting":"bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400",
  "Rotation Fresh Leads":"bg-violet-50 text-violet-600 dark:bg-violet-900/30 dark:text-violet-400",
  "Meeting":             "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400",
};

export const CSV_HEADERS = ["Client Name", "Client Number", "Interest Type", "Interest Details", "Budget", "Source", "Lead Date", "Notes"];

// ── Identity ──────────────────────────────────────────────────────────────────
export function loadLeadsIdentity(): LeadsIdentity | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(IDENTITY_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw) as LeadsIdentity;
    // Re-derive role flags from current employees list to avoid stale cache after a role change
    const emp = employees.find(e => e.id === cached.employeeId);
    if (emp) {
      cached.isFullAccess = isFullAccessRole(emp.role);
      cached.isManager    = isManagerRole(emp.role);
      cached.isMarketing  = isMarketingRole(emp.role);
      cached.isSales      = isSalesRole(emp.role);
    }
    return cached;
  } catch { return null; }
}
export function saveLeadsIdentity(identity: LeadsIdentity) {
  localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
}
export function clearLeadsIdentity() {
  localStorage.removeItem(IDENTITY_KEY);
}

// ── Seed data ─────────────────────────────────────────────────────────────────
const SEED_KEY = "opshub_leads_seeded_v1";

function isoDate(daysAgo: number): string {
  const d = new Date(); d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function isoTs(daysAgo: number, hour = 10, min = 0): string {
  const d = new Date(); d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, min, 0, 0); return d.toISOString();
}

function seedLeadsOnce() {
  if (localStorage.getItem(SEED_KEY)) return;
  const leads: Lead[] = [
    {
      id: "sl-001", clientName: "Mohamed Hassan", clientNumber: "01012345678",
      interestType: "Residential", interestDetails: "2BR apartment, New Cairo, ground floor preferred",
      budget: "2.5M EGP", unitType: "Apartment", project: "Madinaty",
      source: "Facebook Ad", channel: "Marketing Campaigns",
      submittedById: "adam-wael", submittedByName: "Adam Wael",
      assignedToId: "ahmed-khalil", assignedToName: "Ahmed Khalil",
      assignedById: "omar-nasser", assignedByName: "Omar Nasser", assignedAt: isoTs(5),
      status: "Contacted", starRating: 4, leadDate: isoDate(7), notes: "Very warm lead, budget confirmed",
      lastActionType: "Follow up", lastActionDate: isoTs(2), nextActionDate: isoTs(-1),
      createdAt: isoTs(7),
    },
    {
      id: "sl-002", clientName: "Fatma El-Sayed", clientNumber: "01123456789",
      interestType: "Residential", interestDetails: "Villa or twin house, 6th October",
      budget: "6M EGP", unitType: "Villa", project: "",
      source: "WhatsApp Campaign", channel: "Marketing Campaigns",
      submittedById: "lina-samy", submittedByName: "Lina Samy",
      assignedToId: "nour-adel", assignedToName: "Nour Adel",
      assignedById: "omar-nasser", assignedByName: "Omar Nasser", assignedAt: isoTs(3),
      status: "Qualified", starRating: 5, leadDate: isoDate(5), notes: "Looking to buy within 2 months",
      lastActionType: "Follow up to meeting", lastActionDate: isoTs(1), nextActionDate: isoTs(1),
      createdAt: isoTs(5),
    },
    {
      id: "sl-003", clientName: "Khaled Abdel-Aziz", clientNumber: "01234567890",
      interestType: "Commercial", interestDetails: "Office space 100-150 sqm, New Capital",
      budget: "4.5M EGP", unitType: "Office",
      source: "Cold Call", channel: "Marketing Organic",
      submittedById: "ahmed-khalil", submittedByName: "Ahmed Khalil",
      assignedToId: "ahmed-khalil", assignedToName: "Ahmed Khalil",
      assignedById: "omar-nasser", assignedByName: "Omar Nasser", assignedAt: isoTs(10),
      status: "Qualified", starRating: 3, leadDate: isoDate(12), notes: "Needs financing info",
      lastActionType: "Meeting", lastActionDate: isoTs(3), nextActionDate: isoTs(2),
      createdAt: isoTs(12),
    },
    {
      id: "sl-004", clientName: "Nada Ramzy", clientNumber: "01098765432",
      interestType: "Residential", interestDetails: "Studio or 1BR, Fifth Settlement",
      budget: "1.2M EGP", unitType: "Studio",
      source: "Instagram Ad", channel: "Marketing Campaigns",
      submittedById: "lina-samy", submittedByName: "Lina Samy",
      assignedToId: "ahmed-khalil", assignedToName: "Ahmed Khalil",
      assignedById: "hana-ibrahim", assignedByName: "Hana Ibrahim", assignedAt: isoTs(2),
      status: "New", starRating: 2, leadDate: isoDate(3), notes: "",
      lastActionType: "No Answer", lastActionDate: isoTs(1), nextActionDate: isoTs(0),
      createdAt: isoTs(3),
    },
    {
      id: "sl-005", clientName: "Sherif Mansour", clientNumber: "01511223344",
      interestType: "Residential", interestDetails: "3BR, New Capital R7",
      budget: "3.8M EGP", unitType: "Apartment",
      source: "Referral", channel: "Marketing Organic",
      submittedById: "ahmed-khalil", submittedByName: "Ahmed Khalil",
      assignedToId: "ahmed-khalil", assignedToName: "Ahmed Khalil",
      assignedById: "karim-mansour", assignedByName: "Karim Mansour", assignedAt: isoTs(1),
      status: "Won", starRating: 5, leadDate: isoDate(20), notes: "Closed deal — Midtown 4A",
      lastActionType: "Meeting", lastActionDate: isoTs(4),
      createdAt: isoTs(20),
    },
    {
      id: "sl-006", clientName: "Amira Fathy", clientNumber: "01022334455",
      interestType: "Administrative - Clinic", interestDetails: "Dental clinic 60-80 sqm, Mostakbal City",
      budget: "2M EGP", unitType: "Clinic",
      source: "Walk-in", channel: "Marketing Organic",
      submittedById: "adam-wael", submittedByName: "Adam Wael",
      assignedToId: "ahmed-khalil", assignedToName: "Ahmed Khalil",
      assignedById: "omar-nasser", assignedByName: "Omar Nasser", assignedAt: isoTs(4),
      status: "Contacted", starRating: 3, leadDate: isoDate(6), notes: "Preferred morning meetings",
      lastActionType: "Follow up", lastActionDate: isoTs(3), nextActionDate: isoTs(-2),
      createdAt: isoTs(6),
    },
    {
      id: "sl-007", clientName: "Tamer El-Gindy", clientNumber: "01099887766",
      interestType: "Residential", interestDetails: "Chalet or seasonal unit, North Coast",
      budget: "1.8M EGP", unitType: "Chalet",
      source: "TikTok", channel: "Marketing Campaigns",
      submittedById: "lina-samy", submittedByName: "Lina Samy",
      assignedToId: "nour-adel", assignedToName: "Nour Adel",
      assignedById: "hana-ibrahim", assignedByName: "Hana Ibrahim", assignedAt: isoTs(1),
      status: "New", starRating: 0, leadDate: isoDate(2), notes: "",
      lastActionType: "No Answer At All", lastActionDate: isoTs(1), nextActionDate: isoTs(-1),
      createdAt: isoTs(2),
    },
    {
      id: "sl-008", clientName: "Rasha Galal", clientNumber: "01155667788",
      interestType: "Residential", interestDetails: "2BR semi-finished, New Cairo",
      budget: "2.2M EGP", unitType: "Apartment",
      source: "Facebook Ad", channel: "Marketing Campaigns",
      submittedById: "adam-wael", submittedByName: "Adam Wael",
      assignedToId: "nour-adel", assignedToName: "Nour Adel",
      assignedById: "omar-nasser", assignedByName: "Omar Nasser", assignedAt: isoTs(6),
      status: "Disqualified", starRating: 1, leadDate: isoDate(14), notes: "Budget too low for target projects",
      lastActionType: "Follow up", lastActionDate: isoTs(5),
      createdAt: isoTs(14),
    },
    {
      id: "sl-009", clientName: "Hassan Nabil", clientNumber: "01033445566",
      interestType: "Residential", interestDetails: "Penthouse, Zayed or Sheikh Zayed",
      budget: "8M EGP", unitType: "Penthouse",
      source: "Previous Client", channel: "Marketing Organic",
      submittedById: "ahmed-khalil", submittedByName: "Ahmed Khalil",
      assignedToId: "ahmed-khalil", assignedToName: "Ahmed Khalil",
      assignedById: "karim-mansour", assignedByName: "Karim Mansour", assignedAt: isoTs(8),
      status: "Qualified", starRating: 5, leadDate: isoDate(10), notes: "High-net worth client, previous buyer",
      lastActionType: "Meeting", lastActionDate: isoTs(2), nextActionDate: isoTs(3),
      createdAt: isoTs(10),
    },
    {
      id: "sl-010", clientName: "Mona El-Wakil", clientNumber: "01266778899",
      interestType: "Service Hotel Apartment", interestDetails: "Hotel apartment for investment, New Capital",
      budget: "3M EGP", unitType: "Hotel Apartment",
      source: "Exhibition / Event", channel: "Marketing Organic",
      submittedById: "lina-samy", submittedByName: "Lina Samy",
      assignedToId: "nour-adel", assignedToName: "Nour Adel",
      assignedById: "omar-nasser", assignedByName: "Omar Nasser", assignedAt: isoTs(3),
      status: "Contacted", starRating: 3, leadDate: isoDate(5), notes: "Purely investment, wants yield data",
      lastActionType: "Follow up to meeting", lastActionDate: isoTs(1), nextActionDate: isoTs(1),
      createdAt: isoTs(5),
    },
    {
      id: "sl-011", clientName: "Adel Fawzy", clientNumber: "01044556677",
      interestType: "Residential", interestDetails: "Ground floor with garden, October",
      budget: "2.8M EGP", unitType: "Apartment",
      source: "Snapchat", channel: "Marketing Campaigns",
      submittedById: "adam-wael", submittedByName: "Adam Wael",
      status: "Fresh", starRating: 0, leadDate: isoDate(1), notes: "",
      createdAt: isoTs(1),
    },
    {
      id: "sl-012", clientName: "Dalia Samir", clientNumber: "01177889900",
      interestType: "Residential", interestDetails: "2BR fully finished, Fifth Settlement",
      budget: "3.2M EGP", unitType: "Apartment",
      source: "Instagram Ad", channel: "Marketing Campaigns",
      submittedById: "lina-samy", submittedByName: "Lina Samy",
      status: "Fresh", starRating: 0, leadDate: isoDate(0), notes: "",
      createdAt: isoTs(0, 9),
    },
    {
      id: "sl-013", clientName: "Yasser Badr", clientNumber: "01566778899",
      interestType: "Commercial", interestDetails: "Retail shop 40-60 sqm, Mostakbal City",
      budget: "1.5M EGP", unitType: "Retail",
      source: "Cold Call", channel: "Marketing Organic",
      submittedById: "ahmed-khalil", submittedByName: "Ahmed Khalil",
      assignedToId: "ahmed-khalil", assignedToName: "Ahmed Khalil",
      assignedById: "omar-nasser", assignedByName: "Omar Nasser", assignedAt: isoTs(7),
      status: "New", starRating: 2, leadDate: isoDate(9), notes: "Interested in ground floor retail",
      lastActionType: "No Answer", lastActionDate: isoTs(2), nextActionDate: isoTs(-3),
      createdAt: isoTs(9),
    },
    {
      id: "sl-014", clientName: "Noha Ismail", clientNumber: "01033112233",
      interestType: "Residential", interestDetails: "Villa, Zayed",
      budget: "10M EGP", unitType: "Villa",
      source: "Referral", channel: "Marketing Organic",
      submittedById: "ahmed-khalil", submittedByName: "Ahmed Khalil",
      assignedToId: "ahmed-khalil", assignedToName: "Ahmed Khalil",
      assignedById: "karim-mansour", assignedByName: "Karim Mansour", assignedAt: isoTs(2),
      status: "Qualified", starRating: 5, leadDate: isoDate(4), notes: "Top priority — VIP referral from Sherif Mansour",
      lastActionType: "Follow up to meeting", lastActionDate: isoTs(1), nextActionDate: isoTs(1),
      createdAt: isoTs(4),
    },
    {
      id: "sl-015", clientName: "Walid Sobhy", clientNumber: "01299001122",
      interestType: "Residential", interestDetails: "2BR or 3BR, New Capital",
      budget: "2.1M EGP", unitType: "Apartment",
      source: "WhatsApp Campaign", channel: "Marketing Campaigns",
      submittedById: "lina-samy", submittedByName: "Lina Samy",
      assignedToId: "ahmed-khalil", assignedToName: "Ahmed Khalil",
      assignedById: "hana-ibrahim", assignedByName: "Hana Ibrahim", assignedAt: isoTs(1),
      status: "Contacted", starRating: 2, leadDate: isoDate(2), notes: "",
      lastActionType: "No Answer At All", lastActionDate: isoTs(0, 14), nextActionDate: isoTs(-2),
      createdAt: isoTs(2),
    },
    {
      id: "sl-016", clientName: "Basma Khalifa", clientNumber: "01155001122",
      interestType: "Residential", interestDetails: "Studio, New Cairo, investment",
      budget: "900K EGP", unitType: "Studio",
      source: "TikTok", channel: "Marketing Campaigns",
      submittedById: "adam-wael", submittedByName: "Adam Wael",
      status: "Fresh", starRating: 0, leadDate: isoDate(0), notes: "",
      createdAt: isoTs(0, 11),
    },
    {
      id: "sl-017", clientName: "Hossam El-Din", clientNumber: "01022001133",
      interestType: "Administrative - Clinic", interestDetails: "Medical center 200 sqm",
      budget: "5.5M EGP",
      source: "Walk-in", channel: "Marketing Organic",
      submittedById: "ahmed-khalil", submittedByName: "Ahmed Khalil",
      assignedToId: "nour-adel", assignedToName: "Nour Adel",
      assignedById: "omar-nasser", assignedByName: "Omar Nasser", assignedAt: isoTs(5),
      status: "New", starRating: 3, leadDate: isoDate(7), notes: "Looking at multiple developers",
      lastActionType: "Follow up", lastActionDate: isoTs(3), nextActionDate: isoTs(-1),
      createdAt: isoTs(7),
    },
    {
      id: "sl-018", clientName: "Rana Hamdy", clientNumber: "01511002233",
      interestType: "Residential", interestDetails: "3BR + garden, Mostakbal City",
      budget: "4.2M EGP", unitType: "Apartment",
      source: "Facebook Ad", channel: "Marketing Campaigns",
      submittedById: "lina-samy", submittedByName: "Lina Samy",
      assignedToId: "nour-adel", assignedToName: "Nour Adel",
      assignedById: "hana-ibrahim", assignedByName: "Hana Ibrahim", assignedAt: isoTs(3),
      status: "Contacted", starRating: 4, leadDate: isoDate(5), notes: "Serious buyer, husband joining next meeting",
      lastActionType: "Follow up to meeting", lastActionDate: isoTs(2), nextActionDate: isoTs(2),
      createdAt: isoTs(5),
    },
    {
      id: "sl-019", clientName: "Ahmed Galal", clientNumber: "01044001122",
      interestType: "Residential", interestDetails: "Duplex, October or Zayed",
      budget: "5M EGP", unitType: "Duplex",
      source: "Previous Client", channel: "Marketing Organic",
      submittedById: "ahmed-khalil", submittedByName: "Ahmed Khalil",
      assignedToId: "ahmed-khalil", assignedToName: "Ahmed Khalil",
      assignedById: "karim-mansour", assignedByName: "Karim Mansour", assignedAt: isoTs(9),
      status: "Qualified", starRating: 4, leadDate: isoDate(11), notes: "Upgrade from previous 2BR unit",
      lastActionType: "Meeting", lastActionDate: isoTs(4), nextActionDate: isoTs(3),
      createdAt: isoTs(11),
    },
    {
      id: "sl-020", clientName: "Maha Sherif", clientNumber: "01288001144",
      interestType: "Service Hotel Apartment", interestDetails: "Hotel apt for Airbnb, New Capital",
      budget: "2.4M EGP", unitType: "Hotel Apartment",
      source: "Instagram Ad", channel: "Marketing Campaigns",
      submittedById: "adam-wael", submittedByName: "Adam Wael",
      assignedToId: "nour-adel", assignedToName: "Nour Adel",
      assignedById: "omar-nasser", assignedByName: "Omar Nasser", assignedAt: isoTs(2),
      status: "New", starRating: 2, leadDate: isoDate(3), notes: "",
      lastActionType: "No Answer", lastActionDate: isoTs(1), nextActionDate: isoTs(0),
      createdAt: isoTs(3),
    },
  ];

  const actions: LeadAction[] = [
    { id: "sa-001", leadId: "sl-001", actionType: "Follow up", stageDate: isoTs(-1), answered: true, comment: "Client confirmed still interested. Sending project brochure.", replies: [], createdById: "ahmed-khalil", createdByName: "Ahmed Khalil", createdAt: isoTs(2) },
    { id: "sa-002", leadId: "sl-001", actionType: "No Answer", stageDate: isoTs(2), answered: false, comment: "Called twice, no answer. Will retry tomorrow.", replies: [], createdById: "ahmed-khalil", createdByName: "Ahmed Khalil", createdAt: isoTs(5) },
    { id: "sa-003", leadId: "sl-002", actionType: "Follow up to meeting", stageDate: isoTs(1), answered: true, comment: "Confirmed meeting at site on Saturday. Bringing wife.", replies: [], createdById: "nour-adel", createdByName: "Nour Adel", createdAt: isoTs(1) },
    { id: "sa-004", leadId: "sl-003", actionType: "Meeting", stageDate: isoTs(3), answered: true, comment: "Site visit done. Very positive. Requested payment plan.", replies: [{ id: "sr-001", comment: "Great work! Send him the payment options now.", createdById: "omar-nasser", createdByName: "Omar Nasser", createdAt: isoTs(3, 12) }], createdById: "ahmed-khalil", createdByName: "Ahmed Khalil", createdAt: isoTs(3) },
    { id: "sa-005", leadId: "sl-005", actionType: "Meeting", stageDate: isoTs(4), answered: true, comment: "Deal closed. Unit 4A, Midtown. Signed this afternoon.", replies: [{ id: "sr-002", comment: "Congratulations! Process the paperwork today.", createdById: "karim-mansour", createdByName: "Karim Mansour", createdAt: isoTs(4, 15) }], createdById: "ahmed-khalil", createdByName: "Ahmed Khalil", createdAt: isoTs(4) },
    { id: "sa-006", leadId: "sl-006", actionType: "Follow up", stageDate: isoTs(-2), answered: true, comment: "Client asked for more time. Will circle back next week.", replies: [], createdById: "ahmed-khalil", createdByName: "Ahmed Khalil", createdAt: isoTs(3) },
    { id: "sa-007", leadId: "sl-007", actionType: "No Answer At All", stageDate: isoTs(-1), answered: false, comment: "No response on 3 calls and 2 WhatsApp messages.", replies: [], createdById: "nour-adel", createdByName: "Nour Adel", createdAt: isoTs(1) },
    { id: "sa-008", leadId: "sl-009", actionType: "Meeting", stageDate: isoTs(3), answered: true, comment: "Showed penthouse in Zayed Heights. Very impressed. Thinking.", replies: [], createdById: "ahmed-khalil", createdByName: "Ahmed Khalil", createdAt: isoTs(2) },
    { id: "sa-009", leadId: "sl-013", actionType: "No Answer", stageDate: isoTs(-3), answered: false, comment: "Line busy. Tried 4 times over 2 days.", replies: [], createdById: "ahmed-khalil", createdByName: "Ahmed Khalil", createdAt: isoTs(2) },
    { id: "sa-010", leadId: "sl-014", actionType: "Follow up to meeting", stageDate: isoTs(1), answered: true, comment: "VIP client confirmed. Preparing private tour of Villa B7.", replies: [{ id: "sr-003", comment: "Make sure the showroom is ready. Priority client.", createdById: "karim-mansour", createdByName: "Karim Mansour", createdAt: isoTs(1, 11) }], createdById: "ahmed-khalil", createdByName: "Ahmed Khalil", createdAt: isoTs(1) },
  ];

  localStorage.setItem(LEADS_KEY, JSON.stringify(leads));
  localStorage.setItem(ACTIONS_KEY, JSON.stringify(actions));
  localStorage.setItem(SEED_KEY, "1");
}

// Legacy broker IDs that were removed in the user-switcher trim.
// Leads/actions still pointing at them get rebalanced to Ahmed Khalil / Nour Adel.
const REMOVED_BROKER_REMAP: Record<string, { id: string; name: string }> = {
  "mostafa-raed":  { id: "ahmed-khalil", name: "Ahmed Khalil" },
  "ibrahim-fouad": { id: "ahmed-khalil", name: "Ahmed Khalil" },
  "maya-ali":      { id: "nour-adel",    name: "Nour Adel"    },
  "dina-farouk":   { id: "nour-adel",    name: "Nour Adel"    },
};
const LEADS_MIGRATION_FLAG = "opshub_leads_migrated_removed_brokers_v1";

function migrateRemovedBrokerLeadsOnce() {
  if (localStorage.getItem(LEADS_MIGRATION_FLAG)) return;
  try {
    const rawLeads = localStorage.getItem(LEADS_KEY);
    if (rawLeads) {
      const leads = JSON.parse(rawLeads) as Lead[];
      let changed = false;
      const next = leads.map(l => {
        const copy = { ...l };
        const remapTo = l.assignedToId ? REMOVED_BROKER_REMAP[l.assignedToId] : undefined;
        if (remapTo) { copy.assignedToId = remapTo.id; copy.assignedToName = remapTo.name; changed = true; }
        const remapFrom = l.submittedById ? REMOVED_BROKER_REMAP[l.submittedById] : undefined;
        if (remapFrom) { copy.submittedById = remapFrom.id; copy.submittedByName = remapFrom.name; changed = true; }
        const remapBy = l.assignedById ? REMOVED_BROKER_REMAP[l.assignedById] : undefined;
        if (remapBy) { copy.assignedById = remapBy.id; copy.assignedByName = remapBy.name; changed = true; }
        return copy;
      });
      if (changed) localStorage.setItem(LEADS_KEY, JSON.stringify(next));
    }
    const rawActions = localStorage.getItem(ACTIONS_KEY);
    if (rawActions) {
      const acts = JSON.parse(rawActions) as LeadAction[];
      let changed = false;
      const next = acts.map(a => {
        const remap = REMOVED_BROKER_REMAP[a.createdById];
        if (!remap) return a;
        changed = true;
        return { ...a, createdById: remap.id, createdByName: remap.name };
      });
      if (changed) localStorage.setItem(ACTIONS_KEY, JSON.stringify(next));
    }
  } catch { /* storage unavailable */ }
  localStorage.setItem(LEADS_MIGRATION_FLAG, "1");
}

// ── Leads CRUD ────────────────────────────────────────────────────────────────
export function loadLeads(): Lead[] {
  if (typeof window === "undefined") return [];
  try {
    seedLeadsOnce();
    migrateRemovedBrokerLeadsOnce();
    const raw = localStorage.getItem(LEADS_KEY);
    return raw ? (JSON.parse(raw) as Lead[]) : [];
  } catch { return []; }
}
function saveLeads(leads: Lead[]) {
  localStorage.setItem(LEADS_KEY, JSON.stringify(leads));
  window.dispatchEvent(new CustomEvent(LEADS_EV));
}

export function onLeadsChanged(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(LEADS_EV, cb);
  return () => window.removeEventListener(LEADS_EV, cb);
}

export function addLead(lead: Omit<Lead, "id" | "createdAt" | "status" | "starRating">): Lead {
  const all = loadLeads();
  const newLead: Lead = {
    ...lead,
    id: `lead-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    status: "Fresh",
    starRating: 0,
    createdAt: new Date().toISOString(),
  };
  saveLeads([newLead, ...all]);
  return newLead;
}

export function updateLead(id: string, patch: Partial<Lead>) {
  const all = loadLeads();
  saveLeads(all.map(l => l.id === id ? { ...l, ...patch } : l));
}

export function updateLeadStatus(id: string, status: LeadStatus, byId = "system", byName = "System") {
  const lead = loadLeads().find(l => l.id === id);
  if (lead && lead.status !== status) {
    recordStageChange(id, lead.status, status, byId, byName);
  }
  updateLead(id, { status });
}

function recordStageChange(leadId: string, fromStatus: LeadStatus, toStatus: LeadStatus, byId: string, byName: string) {
  try {
    const raw = localStorage.getItem(STAGE_CHANGES_KEY);
    const all: StageChange[] = raw ? JSON.parse(raw) : [];
    all.push({
      id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      leadId, fromStatus, toStatus,
      changedById: byId, changedByName: byName,
      changedAt: new Date().toISOString(),
    });
    localStorage.setItem(STAGE_CHANGES_KEY, JSON.stringify(all));
  } catch { /* storage error */ }
}

export function loadStageChanges(leadId: string): StageChange[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STAGE_CHANGES_KEY);
    const all: StageChange[] = raw ? JSON.parse(raw) : [];
    return all.filter(c => c.leadId === leadId).sort((a, b) => a.changedAt.localeCompare(b.changedAt));
  } catch { return []; }
}

export function checkDuplicatePhone(phone: string, excludeId?: string): Lead | null {
  if (!phone.trim()) return null;
  const norm = phone.replace(/[\s\-().+]/g, "");
  if (norm.length < 7) return null;
  return loadLeads().find(l => l.id !== excludeId && l.clientNumber.replace(/[\s\-().+]/g, "") === norm) ?? null;
}

export function assignLead(id: string, toId: string, toName: string, byId: string, byName: string, urgent = false) {
  const lead = loadLeads().find(l => l.id === id);
  const updates: Partial<Lead> = {
    assignedToId: toId,
    assignedToName: toName,
    assignedById: byId,
    assignedByName: byName,
    assignedAt: new Date().toISOString(),
    ...(urgent ? { assignmentUrgent: true } : {}),
  };
  // only advance to "New" if lead is still Fresh — never regress a Contacted/Qualified/Won lead
  if (lead && lead.status === "Fresh") updates.status = "New";
  updateLead(id, updates);
}

export function setStarRating(id: string, rating: number) {
  updateLead(id, { starRating: Math.max(0, Math.min(5, rating)) });
}

export function deleteLead(id: string) {
  saveLeads(loadLeads().filter(l => l.id !== id));
  saveActions(loadActions().filter(a => a.leadId !== id));
  // purge orphan notes
  try {
    const notes = JSON.parse(localStorage.getItem(NOTES_KEY) || "[]");
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes.filter((n: { leadId: string }) => n.leadId !== id)));
  } catch { /* storage error */ }
  // purge orphan stage-change history
  try {
    const changes = JSON.parse(localStorage.getItem(STAGE_CHANGES_KEY) || "[]");
    localStorage.setItem(STAGE_CHANGES_KEY, JSON.stringify(changes.filter((c: { leadId: string }) => c.leadId !== id)));
  } catch { /* storage error */ }
}

export function clearLeadActions(leadId: string) {
  saveActions(loadActions().filter(a => a.leadId !== leadId));
}

const LEAD_SOURCE_SET = new Set<string>(LEAD_SOURCES);

export function importLeads(leads: Omit<Lead, "id" | "createdAt" | "status" | "starRating">[]): { imported: number; skipped: number; duplicates: { rowNum: number; existingName: string }[] } {
  const all = loadLeads();
  const duplicates: { rowNum: number; existingName: string }[] = [];
  const newLeads: Lead[] = [];
  leads.forEach((l, i) => {
    const dup = checkDuplicatePhone(l.clientNumber);
    if (dup) { duplicates.push({ rowNum: i + 2, existingName: dup.clientName }); return; }
    // Normalise source: fall back to "Other" for unrecognised values
    const rawSource = (l.source as string || "").trim();
    const source: LeadSource = LEAD_SOURCE_SET.has(rawSource) ? (rawSource as LeadSource) : "Other";
    newLeads.push({
      ...l,
      source,
      id: `lead-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
      status: "Fresh" as LeadStatus,
      starRating: 0,
      createdAt: new Date().toISOString(),
    });
  });
  saveLeads([...newLeads, ...all]);
  return { imported: newLeads.length, skipped: duplicates.length, duplicates };
}

// ── Lead visibility ───────────────────────────────────────────────────────────
export function getVisibleLeads(identity: LeadsIdentity): Lead[] {
  const all = loadLeads();
  if (identity.isFullAccess) return all;
  if (identity.isManager) {
    return all.filter(l =>
      l.assignedToId === identity.employeeId ||
      l.assignedById === identity.employeeId ||
      l.submittedById === identity.employeeId
    );
  }
  if (identity.isMarketing) {
    // marketing sees only their own imported leads (with sales feedback visible on detail)
    return all.filter(l => l.submittedById === identity.employeeId);
  }
  if (identity.isSales) {
    // sales agents see only leads assigned to them
    return all.filter(l => l.assignedToId === identity.employeeId);
  }
  // fallback: own submitted + assigned
  return all.filter(l =>
    l.submittedById === identity.employeeId ||
    l.assignedToId === identity.employeeId
  );
}

// ── Actions CRUD ──────────────────────────────────────────────────────────────
// loadActions() — raw full store; use getLeadActions(id) for a single lead's sorted history
export function loadActions(): LeadAction[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ACTIONS_KEY);
    return raw ? (JSON.parse(raw) as LeadAction[]) : [];
  } catch { return []; }
}
function saveActions(actions: LeadAction[]) {
  localStorage.setItem(ACTIONS_KEY, JSON.stringify(actions));
}

export function getLeadActions(leadId: string): LeadAction[] {
  return loadActions()
    .filter(a => a.leadId === leadId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function addAction(action: Omit<LeadAction, "id" | "createdAt" | "replies">): LeadAction {
  const all = loadActions();
  const newAction: LeadAction = {
    ...action,
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    replies: [],
    createdAt: new Date().toISOString(),
  };
  saveActions([newAction, ...all]);
  // update lead's last action info + status progression
  const statusUpdate: Partial<Lead> = {
    lastActionType: action.actionType,
    lastActionDate: new Date().toISOString(),
    nextActionDate: action.stageDate,
  };
  if (action.answered) {
    const lead = loadLeads().find(l => l.id === action.leadId);
    if (lead) {
      if (lead.status === "Fresh") statusUpdate.status = "New";
      else if (lead.status === "New") statusUpdate.status = "Contacted";
    }
  }
  updateLead(action.leadId, statusUpdate);
  return newAction;
}

export function addReply(actionId: string, reply: Omit<ActionReply, "id" | "createdAt">) {
  const all = loadActions();
  const idx = all.findIndex(a => a.id === actionId);
  if (idx === -1) return;
  const newReply: ActionReply = {
    ...reply,
    id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  all[idx] = { ...all[idx], replies: [...all[idx].replies, newReply] };
  saveActions(all);
}

// ── Lead Notes CRUD ───────────────────────────────────────────────────────────
export function loadLeadNotes(leadId: string): LeadNote[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    const all: LeadNote[] = raw ? JSON.parse(raw) : [];
    return all.filter(n => n.leadId === leadId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch { return []; }
}

function saveAllNotes(notes: LeadNote[]) {
  localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
}

function loadAllNotes(): LeadNote[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

/** Load all notes across all leads — used to build per-lead rating maps in list views */
export function loadAllLeadNotes(): LeadNote[] {
  return loadAllNotes().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addLeadNote(note: Omit<LeadNote, "id" | "createdAt">): LeadNote {
  const all = loadAllNotes();
  const newNote: LeadNote = { ...note, id: `note-${Date.now()}-${Math.random().toString(36).slice(2,6)}`, createdAt: new Date().toISOString() };
  saveAllNotes([newNote, ...all]);
  return newNote;
}

export function deleteLeadNote(noteId: string) {
  saveAllNotes(loadAllNotes().filter(n => n.id !== noteId));
}

// ── Stats helpers ─────────────────────────────────────────────────────────────
export function leadStats(leads: Lead[]) {
  const total       = leads.length;
  const fresh       = leads.filter(l => l.status === "Fresh").length;
  const contacted   = leads.filter(l => l.status === "Contacted").length;
  const qualified   = leads.filter(l => l.status === "Qualified").length;
  const won         = leads.filter(l => l.status === "Won").length;
  const unassigned  = leads.filter(l => !l.assignedToId).length;
  const organic     = leads.filter(l => l.channel === "Marketing Organic").length;
  const campaigns   = leads.filter(l => l.channel === "Marketing Campaigns").length;
  const overdue     = leads.filter(l => l.nextActionDate && new Date(l.nextActionDate) < new Date()).length;
  return { total, fresh, contacted, qualified, won, unassigned, organic, campaigns, overdue };
}
