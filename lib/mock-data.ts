// B Investment — For Real Estate, 6th of October, Egypt
// All data is synthetic demo data only.

import { SEED_CREDENTIALS } from "@/lib/seed-credentials";

const baseEmployees = [
  { id: "karim-mansour", name: "Karim Mansour", role: "CEO / Owner", department: "Executive", status: "Active", email: "karim@binvestment.com", location: "6th of October HQ", joined: "Jan 2021" },
  { id: "sara-el-sayed", name: "Sara El-Sayed", role: "CEO / Owner", department: "Executive", status: "Active", email: "sara.elsayed@binvestment.demo", location: "6th of October HQ", joined: "Jan 2021" },
  { id: "layla-hassan", name: "Layla Hassan", role: "Finance", department: "Finance", status: "Active", email: "layla.hassan@binvestment.demo", location: "6th of October HQ", joined: "Mar 2022" },
  { id: "omar-nasser", name: "Omar Nasser", role: "Sales Manager", department: "Sales", status: "Active", email: "omar.nasser@binvestment.demo", location: "6th of October HQ", joined: "Jun 2022" },
  { id: "hana-ibrahim", name: "Hana Ibrahim", role: "Sales Manager", department: "Sales", status: "Active", email: "hana.ibrahim@binvestment.demo", location: "6th of October HQ", joined: "Sep 2022" },
  { id: "ahmed-khalil", name: "Ahmed Khalil", role: "Broker", department: "Sales", status: "In field", email: "ahmed.khalil@binvestment.demo", location: "New Capital", joined: "Jan 2023" },
  { id: "nour-adel", name: "Nour Adel", role: "Broker", department: "Sales", status: "Active", email: "nour.adel@binvestment.demo", location: "6th of October HQ", joined: "Mar 2023" },
  { id: "youssef-tarek", name: "Youssef Tarek", role: "Operations Admin", department: "Operations", status: "Active", email: "youssef.tarek@binvestment.demo", location: "6th of October HQ", joined: "Feb 2022" },
  { id: "rania-maged", name: "Rania Maged", role: "Operations Admin", department: "Operations", status: "Active", email: "rania.maged@binvestment.demo", location: "6th of October HQ", joined: "May 2022" },
  { id: "adam-wael", name: "Adam Wael", role: "Marketeer", department: "Marketing", status: "Active", email: "adam.wael@binvestment.demo", location: "Remote", joined: "Nov 2023" },
  { id: "lina-samy", name: "Lina Samy", role: "Marketeer", department: "Marketing", status: "Active", email: "lina.samy@binvestment.demo", location: "Remote", joined: "Nov 2023" },
];

// Seeded demo logins carry a hashed credential only and must change it on first login.
export const employees = baseEmployees.map(e => {
  const cred = SEED_CREDENTIALS[e.id];
  return cred ? { ...e, ...cred, mustChangePassword: true } : e;
});

export const zones = [
  { id: "z-1", name: "New Capital", active: true },
  { id: "z-2", name: "Fifth Settlement", active: true },
  { id: "z-3", name: "6th of October", active: true },
  { id: "z-4", name: "Mostakbal City", active: true },
  { id: "z-5", name: "October", active: true },
];

export const outsideMeetingRequests = [
  {
    id: "omr-001",
    employeeName: "Ahmed Khalil",
    employeeRole: "Broker",
    clientName: "Mohammed Al-Rashidy",
    clientNumber: "+20 101 234 5678",
    date: "2026-11-16",
    time: "10:00",
    zone: "New Capital",
    projectName: "Midtown East Tower",
    meetingLocation: "Plot 23, Administrative District, New Capital",
    notes: "Client is interested in Units 4A and 5B. Expecting to close this week.",
    status: "pending" as const,
    submittedAt: "2026-11-15 09:14 AM",
  },
  {
    id: "omr-002",
    employeeName: "Nour Adel",
    employeeRole: "Broker",
    clientName: "Fatima Nour",
    clientNumber: "+20 112 876 5432",
    date: "2026-11-17",
    time: "14:00",
    zone: "Fifth Settlement",
    projectName: "Gardenia Heights",
    meetingLocation: "90th Street, Fifth Settlement, Cairo",
    notes: "",
    status: "approved" as const,
    submittedAt: "2026-11-15 11:30 AM",
  },
  {
    id: "omr-003",
    employeeName: "Nour Adel",
    employeeRole: "Broker",
    clientName: "Tarek Hussain",
    clientNumber: "+20 100 555 9900",
    date: "2026-11-14",
    time: "11:00",
    zone: "Mostakbal City",
    projectName: "Palm Hills Compound",
    meetingLocation: "Palm Hills Sales Centre, Mostakbal City",
    notes: "Second visit — client ready to sign.",
    status: "approved" as const,
    submittedAt: "2026-11-13 08:00 AM",
  },
];

export const excuseRequests = [
  {
    id: "exc-001",
    employeeId: "ahmed-khalil",
    employeeName: "Ahmed Khalil",
    date: "2026-11-10",
    slot: "Morning" as const,
    reason: "Doctor appointment — will arrive by 12:30 PM.",
    status: "approved" as const,
    submittedAt: "2026-11-09 06:00 PM",
    hoursUsed: 1,
  },
  {
    id: "exc-002",
    employeeId: "ahmed-khalil",
    employeeName: "Ahmed Khalil",
    date: "2026-11-05",
    slot: "Evening" as const,
    reason: "Family emergency — need to leave at 6:00 PM.",
    status: "approved" as const,
    submittedAt: "2026-11-05 10:00 AM",
    hoursUsed: 1,
  },
  {
    id: "exc-003",
    employeeId: "nour-adel",
    employeeName: "Nour Adel",
    date: "2026-11-12",
    slot: "Morning" as const,
    reason: "Traffic — car breakdown on Ring Road.",
    status: "pending" as const,
    submittedAt: "2026-11-12 08:45 AM",
    hoursUsed: 1,
  },
];

// Attendance unlock overrides (admin-managed)
export const attendanceUnlocks = [
  { employeeId: "ahmed-khalil", employeeName: "Ahmed Khalil", unlocked: false, reason: "", updatedAt: "" },
  { employeeId: "nour-adel", employeeName: "Nour Adel", unlocked: true, reason: "Temporary — remote project site Nov 14–16", updatedAt: "Nov 14" },
  { employeeId: "omar-nasser", employeeName: "Omar Nasser", unlocked: false, reason: "", updatedAt: "" },
];
