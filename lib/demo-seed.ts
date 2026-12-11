// Demo seeder — populates localStorage with rich scenario data so the user
// can simulate every role and every workflow case.
//
// Designated "today's data" user per role (rich day):
//   • Broker            → Ahmed Khalil
//   • Sales Manager     → Omar Nasser
//   • Operations Admin  → Youssef Tarek
//   • Marketeer         → Adam Wael
//   • Finance           → Layla Hassan
//   • CEO / Owner       → Karim Mansour
//
// The second user in each role stays "fresh" so the clean empty state can be
// demonstrated too.

import { addDaysISO } from "./format";
import { loadEmployees } from "./employees-store";
import {
  loadCRMRequests, loadDailyTasks, loadAdjustments, addCRMRequest,
  addDailyTask, addAdjustment, addExtraTask, markAssessmentBlocked,
  type AdsTaskData, type CallsTaskData, type KnowledgeTaskData,
  type ProjectAssessment, type RotationTaskData,
} from "./crm-store";
import { loadLeads, loadActions, addAction } from "./leads-store";
import { addVisit, addExcuse, decide, loadRequests, closeVisit } from "./requests-store";
import { loadDeals, addDeal, type CommissionParty } from "./deals-store";

const SEED_FLAG = "opshub_demo_seed_v7";

const TODAY_USER = {
  broker:         "ahmed-khalil",
  salesManager:   "omar-nasser",
  opsAdmin:       "youssef-tarek",
  marketeer:      "adam-wael",
  finance:        "layla-hassan",
  ceo:            "karim-mansour",
};

function isoDate(offsetDays: number): string {
  return addDaysISO(offsetDays);
}
function isoTime(offsetDays: number, hour: number, minute: number): string {
  const d = new Date(); d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}
function pick<T>(arr: T[], i: number): T { return arr[i % arr.length]; }

const CLIENT_NAMES = [
  "Rania Hossam", "Yousef Attia", "Mariam Zaki", "Tamer Shafik", "Dina Osman",
  "Karim Nabil", "Salma Ragheb", "Ahmed Gharib", "Noha Samy", "Tarek Fawzy",
];
const LEAD_SOURCES = ["Facebook Ad", "Instagram Ad", "WhatsApp Campaign", "Referral", "Cold Call", "Walk-in"];
const FEEDBACKS = [
  "Interested in site visit next week.",
  "Requested payment plan details.",
  "Comparing with another developer.",
  "Budget confirmed, ready to proceed.",
  "Needs spouse's approval before committing.",
];
const BONUS_NOTES = ["Closed VIP deal ahead of target", "Top performer this week", "Exceeded monthly quota", "Excellent client feedback"];
const DEDUCTION_NOTES = ["Late submission of daily report", "Missed morning check-in", "Incomplete CRM entry", "Unapproved absence"];

const PROJECT_SAMPLES = [
  { name: "Palm Gardens",    company: "Horizon Developments",  location: "New Cairo, 5th Settlement",  acres: "42", finishing: "Fully Finished",           construction: "Off Plan",                 delivery: "2027-06-30" },
  { name: "Riviera Heights", company: "Urban Peak Holdings",    location: "6th of October City",         acres: "28", finishing: "Semi Finished",            construction: "Construction in Progress", delivery: "2026-12-15" },
  { name: "Azure Residence", company: "BlueSky Properties",     location: "Mostakbal City",              acres: "55", finishing: "Fully Finished Furnished", construction: "Off Plan",                 delivery: "2028-03-01" },
  { name: "Olive Park",      company: "Greenline Group",        location: "New Capital, R7",             acres: "36", finishing: "Flexi Finished",           construction: "Ready",                    delivery: "2026-11-30" },
  { name: "Marina Walk",     company: "Coastal Estates",        location: "North Coast, KM 128",         acres: "18", finishing: "Fully Finished",           construction: "Off Plan",                 delivery: "2027-09-20" },
  { name: "Cedar Towers",    company: "Pyramid Builders",       location: "Nasr City",                   acres: "12", finishing: "Core, Shell",              construction: "Construction in Progress", delivery: "2026-10-01" },
];

function makeAssessment(empName: string, date: string, idx: number): ProjectAssessment {
  const p = PROJECT_SAMPLES[idx % PROJECT_SAMPLES.length];
  return {
    salesName: empName,
    date,
    projectType: "Residential",
    projectName: p.name,
    companyName: p.company,
    previousWork: `${p.company} delivered 3 compounds in the last 5 years with on-time handover.`,
    location: p.location,
    projectArea: p.acres,
    projectDetails: "Gated community with clubhouse, swimming pools, kids area, retail strip, and 24/7 security.",
    unitTable: [],
    unitTypes: "Apartments (1BR-3BR), penthouses, duplexes",
    pricesAndAcres: "Starting from 2.5M EGP for 1BR, up to 9M EGP for penthouse",
    paymentPlan: "10% down, 5% after 3 months, rest over 8 years equal installments.",
    finishingType: p.finishing,
    construction: p.construction,
    deliveryDate: p.delivery,
    maintenance: "8% of unit price, paid on handover.",
    investorType: "ECG Consultants",
    managementAndOperations: "Property management by the developer for the first 3 years.",
    termsOfContract: "Standard contract, 5% reservation deposit refundable within 14 days.",
    sellingPoints: "Prime location, strong developer reputation, flexible payment plan, quality finishing.",
    weaknessPoints: "Delivery date is 2+ years out; limited parking in some phases.",
    additionalNotes: "Developer offers a 2% discount on cash payments above 50%.",
    owner: "",
  };
}

export function seedDemoData(): void {
  if (typeof window === "undefined") return;
  if (localStorage.getItem(SEED_FLAG)) return;

  const employees = loadEmployees().filter(e => e.status !== "Inactive");
  const brokers = employees.filter(e => e.role === "Broker" || e.role === "Sales Manager");
  const todayStr = isoDate(0);
  const yesterday = isoDate(-1);
  const existingActions = loadActions();

  // ── YESTERDAY: full completed day for every broker (shows history) ──────
  // Check per task-type so earlier incomplete seeds get topped up with missing types.
  brokers.forEach((emp, idx) => {
    const yesterdayTasks = loadDailyTasks().filter(t => t.employeeId === emp.id && t.date === yesterday);
    const hasType = (t: string) => yesterdayTasks.some(x => x.taskType === t);

    if (!hasType("ads")) addDailyTask({
      employeeId: emp.id, employeeName: emp.name, date: yesterday, taskType: "ads",
      data: {
        urls: [`https://facebook.com/post/${emp.id}-1`, `https://instagram.com/p/${emp.id}-2`, `https://tiktok.com/@${emp.id}/video/3`],
        confirmedToday: true, platform: ["Facebook", "Instagram", "TikTok"],
      } as AdsTaskData,
    });
    if (!hasType("calls")) addDailyTask({
      employeeId: emp.id, employeeName: emp.name, date: yesterday, taskType: "calls",
      data: { freshCalls: 3 + (idx % 4), oldCalls: 5 + (idx % 6), delayCalls: 1 + (idx % 3) } as CallsTaskData,
    });
    if (!hasType("rotation")) {
      const peers = brokers.filter(b => b.id !== emp.id).slice(0, 2);
      addDailyTask({
        employeeId: emp.id, employeeName: emp.name, date: yesterday, taskType: "rotation",
        data: { rotatedWithIds: peers.map(p => p.id), rotatedWithNames: peers.map(p => p.name), notes: "Discussed pipeline and next steps." } as RotationTaskData,
      });
    }
    if (!hasType("knowledge")) {
      for (let a = 0; a < 2; a++) {
        addDailyTask({
          employeeId: emp.id, employeeName: emp.name, date: yesterday, taskType: "knowledge",
          data: { assessment: makeAssessment(emp.name, yesterday, idx * 2 + a) } as KnowledgeTaskData,
        });
      }
    }
  });

  // ── CRM Requests for the past 5 days (every broker) ─────────────────────
  brokers.forEach((emp, idx) => {
    const hasReqs = loadCRMRequests().some(r => r.employeeId === emp.id);
    if (hasReqs) return;
    const count = 2 + (idx % 2);
    for (let i = 0; i < count; i++) {
      addCRMRequest({
        employeeId: emp.id, employeeName: emp.name, date: isoDate(-i - 1),
        clientName: pick(CLIENT_NAMES, idx * 3 + i),
        clientNumber: "0101" + String(2000000 + idx * 97 + i * 13).slice(0, 7),
        leadSource: pick(LEAD_SOURCES, idx + i),
        budget: `${2 + (idx + i) % 5}M EGP`,
        feedback: pick(FEEDBACKS, idx + i),
      });
    }
  });

  // ── Monthly adjustments: bonuses + deductions for every active employee ─
  const now = new Date();
  employees.forEach((emp, idx) => {
    if (loadAdjustments().some(a => a.employeeId === emp.id)) return;
    if (!["Sales", "Operations", "Marketing", "Finance"].includes(emp.department)) return;

    const bonusDay = Math.max(1, now.getDate() - (3 + (idx % 10)));
    addAdjustment({
      employeeId: emp.id, employeeName: emp.name,
      date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(bonusDay).padStart(2, "0")}`,
      kind: "bonus", days: [0.25, 0.5, 1, 2][idx % 4],
      note: pick(BONUS_NOTES, idx), createdBy: "Karim Mansour",
    });
    if (idx % 3 !== 0) {
      const dedDay = Math.max(1, now.getDate() - (7 + (idx % 8)));
      addAdjustment({
        employeeId: emp.id, employeeName: emp.name,
        date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(dedDay).padStart(2, "0")}`,
        kind: "deduction", days: [0.25, 0.5, 1][idx % 3],
        note: pick(DEDUCTION_NOTES, idx), createdBy: "Karim Mansour",
      });
    }
  });

  // ─────────────────────────────────────────────────────────────────────────
  // TODAY'S DATA (one user per role only — the other stays fresh)
  // ─────────────────────────────────────────────────────────────────────────

  // ── Ahmed Khalil (Broker) — rich day in progress ───────────────────────
  const ahmed = employees.find(e => e.id === TODAY_USER.broker);
  if (ahmed) {
    const hasToday = existingActions.some(a => a.createdById === ahmed.id && a.createdAt.startsWith(todayStr));
    if (!hasToday) {
      const myLeads = loadLeads().filter(l => l.assignedToId === ahmed.id || l.submittedById === ahmed.id);
      // 2 call actions for auto-detect
      if (myLeads[0]) addAction({
        leadId: myLeads[0].id, actionType: "No Answer", stageDate: isoTime(1, 10, 0),
        answered: false, comment: "No answer, will try again later today.",
        createdById: ahmed.id, createdByName: ahmed.name,
      });
      if (myLeads[1]) addAction({
        leadId: myLeads[1].id, actionType: "Follow up", stageDate: isoTime(1, 14, 0),
        answered: true, comment: "Client answered — asked about payment plan, sending brochure.",
        createdById: ahmed.id, createdByName: ahmed.name,
      });
      // 1 rotation action
      if (myLeads[2]) {
        const target = brokers.find(b => b.id !== ahmed.id);
        if (target) addAction({
          leadId: myLeads[2].id, actionType: "Rotation Fresh Leads", stageDate: isoTime(0, 15, 0),
          answered: false, comment: `Rotated to ${target.name} — not matching my active portfolio.`,
          createdById: ahmed.id, createdByName: ahmed.name,
        });
      }
    }
    // 1 request + 1 knowledge for today
    if (!loadCRMRequests().some(r => r.employeeId === ahmed.id && r.date === todayStr)) {
      addCRMRequest({
        employeeId: ahmed.id, employeeName: ahmed.name, date: todayStr,
        clientName: "Hossam Elzeini", clientNumber: "01099887766",
        leadSource: "Referral", budget: "4M EGP", feedback: "Hot lead, wants a site visit this week.",
      });
    }
    if (!loadDailyTasks().some(t => t.employeeId === ahmed.id && t.date === todayStr && t.taskType === "knowledge")) {
      addDailyTask({
        employeeId: ahmed.id, employeeName: ahmed.name, date: todayStr, taskType: "knowledge",
        data: { assessment: makeAssessment(ahmed.name, todayStr, 4) } as KnowledgeTaskData,
      });
    }
    // Extra task assigned to Ahmed by manager (with a deduction attached)
    addExtraTask({
      targetEmployeeId: ahmed.id, targetEmployeeName: ahmed.name,
      assignedDate: todayStr,
      note: "Submit outstanding receipts from last field visit before 5 PM.",
      createdBy: "Omar Nasser", deductionDays: 0.25,
    });
    // Assessment lock — Ahmed is locked from re-submitting the "knowledge" task today
    markAssessmentBlocked(ahmed.id, ahmed.name, "knowledge", "Projects in Market", todayStr);
  }

  // ── TODAY's meetings (visits) ─ different statuses for coverage ────────
  const todayVisits = loadRequests().visits;
  if (!todayVisits.some(v => v.date === todayStr && v.employeeName === "Ahmed Khalil")) {
    // Approved meeting (Ahmed, today)
    addVisit({
      employeeName: "Ahmed Khalil", employeeRole: "Broker",
      clientName: "Walid Elbadry", clientNumber: "01011223344",
      date: todayStr, time: "11:30", zone: "New Capital",
      projectName: "Midtown East Tower",
      meetingLocation: "Midtown East Tower — New Capital, R5",
      notes: "Walk-through for interested VIP client.",
    });
    // Rejected meeting (Ahmed, tomorrow — manager pushed back)
    addVisit({
      employeeName: "Ahmed Khalil", employeeRole: "Broker",
      clientName: "Noura Elshamy", clientNumber: "01122334455",
      date: isoDate(1), time: "16:00", zone: "6th of October",
      projectName: "Riviera Heights",
      meetingLocation: "Riviera Heights Sales Office",
      notes: "Second visit for payment plan review.",
    });
    // Pending meeting (Nour Adel — stays pending so approver sees it)
    addVisit({
      employeeName: "Nour Adel", employeeRole: "Broker",
      clientName: "Tarek Fahim", clientNumber: "01033445566",
      date: isoDate(2), time: "10:00", zone: "Mostakbal City",
      projectName: "Azure Residence R4",
      meetingLocation: "Azure Residence — main showroom",
      notes: "Showing 2BR and 3BR options.",
    });
    // Apply decisions (approve Ahmed's first, reject Ahmed's second)
    const refreshed = loadRequests().visits;
    const approved = refreshed.find(v => v.clientName === "Walid Elbadry");
    const rejected = refreshed.find(v => v.clientName === "Noura Elshamy");
    if (approved) decide("visit", approved.id, "approved", "Approved — brief client on new financing option.");
    if (rejected) decide("visit", rejected.id, "rejected", "Client conflicts with scheduled call — reschedule next week.");
  }

  // ── TODAY's excuses — one approved, one rejected, one pending ──────────
  const existingExcuses = loadRequests().excuses;
  if (!existingExcuses.some(e => e.employeeName === "Ahmed Khalil" && e.date === todayStr)) {
    addExcuse({
      employeeId: "ahmed-khalil", employeeName: "Ahmed Khalil", date: todayStr, slot: "Morning",
      reason: "Doctor appointment — follow-up visit.", hoursUsed: 2,
    });
    addExcuse({
      employeeId: "nour-adel", employeeName: "Nour Adel", date: todayStr, slot: "Evening",
      reason: "Family errand.", hoursUsed: 1,
    });
    addExcuse({
      employeeId: "adam-wael", employeeName: "Adam Wael", date: todayStr, slot: "Morning",
      reason: "Car service appointment.", hoursUsed: 2,
    });
    const freshEx = loadRequests().excuses;
    const toApprove = freshEx.find(e => e.employeeName === "Ahmed Khalil" && e.date === todayStr);
    const toReject  = freshEx.find(e => e.employeeName === "Nour Adel" && e.date === todayStr);
    if (toApprove) decide("excuse", toApprove.id, "approved", "Approved — attach the medical note on return.");
    if (toReject)  decide("excuse", toReject.id, "rejected", "Hours budget already at limit this month.");
    // Adam Wael's stays pending for approvers to see.
  }

  // ── Closed meetings (past, with receipts & costs) — for Finance dashboard ─
  const existingClosedMeetings = loadRequests().visits.filter(v => v.closed);
  if (existingClosedMeetings.length === 0) {
    const closedTemplates = [
      {
        employeeName: "Ahmed Khalil", employeeRole: "Broker",
        clientName: "Hossam Elzeini", clientNumber: "01099887766",
        date: isoDate(-5), time: "11:00",
        zone: "New Capital",
        projectName: "Midtown East Tower",
        meetingLocation: "Midtown East Tower — sales office, R5",
        notes: "Payment plan review for 2BR unit.",
        outcomeNotes: "Client signed reservation form. Transfer expected within 48 hours.",
        transportationCost: 350,
        receipts: ["uber-receipt-nov16.pdf", "parking-ticket.jpg"],
      },
      {
        employeeName: "Ahmed Khalil", employeeRole: "Broker",
        clientName: "Samir El-Fouly", clientNumber: "01066778899",
        date: isoDate(-9), time: "15:30",
        zone: "6th of October",
        projectName: "Riviera Heights",
        meetingLocation: "Riviera Heights Villa 7",
        notes: "Villa viewing + site tour.",
        outcomeNotes: "Impressed with finishing; wants a second visit with spouse.",
        transportationCost: 520,
        receipts: ["uber-roundtrip.pdf"],
      },
      {
        employeeName: "Nour Adel", employeeRole: "Broker",
        clientName: "Yasmine Rifaat", clientNumber: "01011224455",
        date: isoDate(-3), time: "10:00",
        zone: "Mostakbal City",
        projectName: "Azure Residence",
        meetingLocation: "Azure Residence — main showroom",
        notes: "Showing 1BR and 2BR units.",
        outcomeNotes: "Chose 2BR unit R4-203; contract to be issued next week.",
        transportationCost: 280,
        receipts: ["careem-receipt.pdf", "coffee-receipt.jpg"],
      },
    ];

    closedTemplates.forEach(tpl => {
      addVisit({
        employeeName: tpl.employeeName, employeeRole: tpl.employeeRole,
        clientName: tpl.clientName, clientNumber: tpl.clientNumber,
        date: tpl.date, time: tpl.time, zone: tpl.zone,
        projectName: tpl.projectName, meetingLocation: tpl.meetingLocation,
        notes: tpl.notes,
      });
      const refreshed = loadRequests().visits;
      const fresh = refreshed.find(v => v.clientName === tpl.clientName && v.date === tpl.date);
      if (fresh) {
        decide("visit", fresh.id, "approved", "Approved by manager.");
        closeVisit(fresh.id, tpl.outcomeNotes, "office");
      }
    });
  }

  // ── Deals — created from Won leads (shown in Client Lifecycle → Deals) ──
  if (loadDeals().length === 0) {
    const wonLeads = loadLeads().filter(l => l.status === "Won");
    const salesManager = employees.find(e => e.id === TODAY_USER.salesManager);
    const marketeer    = employees.find(e => e.id === TODAY_USER.marketeer);

    const dealTemplates: Array<{
      projectName: string; developer: string; unitType: string; unitNo: string;
      area: string; unitPrice: number; devPct: number; status: "Reservation" | "Contract" | "Paid";
      reservationDaysAgo: number; contractDaysAgo: number;
    }> = [
      { projectName: "Midtown East Tower", developer: "Horizon Developments", unitType: "Apartment", unitNo: "4A-203", area: "148", unitPrice: 5_200_000, devPct: 4.5, status: "Contract",    reservationDaysAgo: 18, contractDaysAgo: 4 },
      { projectName: "Palm Gardens",       developer: "Urban Peak Holdings",   unitType: "Villa",     unitNo: "V-12",    area: "320", unitPrice: 12_800_000, devPct: 5.0, status: "Paid",        reservationDaysAgo: 45, contractDaysAgo: 22 },
      { projectName: "Azure Residence",    developer: "BlueSky Properties",    unitType: "Penthouse", unitNo: "R4-PH1",  area: "260", unitPrice: 9_400_000,  devPct: 4.0, status: "Reservation", reservationDaysAgo: 6,  contractDaysAgo: 0 },
      { projectName: "Olive Park",         developer: "Greenline Group",       unitType: "Apartment", unitNo: "B2-105",  area: "165", unitPrice: 4_100_000,  devPct: 4.5, status: "Contract",    reservationDaysAgo: 30, contractDaysAgo: 10 },
    ];

    dealTemplates.forEach((tpl, i) => {
      const lead = wonLeads[i % Math.max(wonLeads.length, 1)];
      const broker = lead
        ? employees.find(e => e.id === lead.assignedToId) ?? employees.find(e => e.id === TODAY_USER.broker)
        : employees.find(e => e.id === TODAY_USER.broker);
      if (!broker) return;

      const devCommissionAmount = Math.round(tpl.unitPrice * tpl.devPct / 100);

      // Commission split: Sales 50%, Team Leader 10%, Marketing Agent 5% (if marketeer exists)
      const parties: CommissionParty[] = [
        { role: "Sales", employeeId: broker.id, employeeName: broker.name, pct: 50,
          amount: Math.round(devCommissionAmount * 0.5) },
      ];
      if (salesManager) parties.push({
        role: "TeamLeader" as const, employeeId: salesManager.id, employeeName: salesManager.name,
        pct: 10, amount: Math.round(devCommissionAmount * 0.1),
      });
      if (marketeer) parties.push({
        role: "MarketingAgent" as const, employeeId: marketeer.id, employeeName: marketeer.name,
        pct: 5, amount: Math.round(devCommissionAmount * 0.05),
      });

      const companyNet = devCommissionAmount - parties.reduce((s, p) => s + p.amount, 0);
      const reservationDate = isoDate(-tpl.reservationDaysAgo);
      const contractDate = tpl.contractDaysAgo > 0 ? isoDate(-tpl.contractDaysAgo) : "";

      addDeal({
        leadId: lead?.id ?? `seed-deal-${i}`,
        clientName: lead?.clientName ?? pick(CLIENT_NAMES, i + 5),
        clientNumber: lead?.clientNumber ?? `0101${String(5000000 + i * 37).slice(0, 7)}`,
        projectName: tpl.projectName,
        developerName: tpl.developer,
        unitType: tpl.unitType,
        unitNumber: tpl.unitNo,
        area: tpl.area,
        unitPrice: tpl.unitPrice,
        developerCommissionPct: tpl.devPct,
        developerCommissionAmount: devCommissionAmount,
        parties,
        companyNet,
        dealStatus: tpl.status,
        reservationDate,
        contractDate,
        notes: tpl.status === "Paid" ? "Full payment received; keys handed over." :
               tpl.status === "Contract" ? "Contract signed; awaiting final installment." :
               "Reservation deposit received.",
        createdById: broker.id,
        createdByName: broker.name,
      });
    });
  }

  localStorage.setItem(SEED_FLAG, "1");
}
