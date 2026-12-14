import { todayISO } from "@/lib/format";
import {
  LeadTeam, LeadsIdentity,
  CSV_HEADERS,
  isFullAccessRole, isManagerRole, isMarketingRole, isSalesRole,
  saveLeadsIdentity,
} from "@/lib/leads-store";
import { loadEmployees } from "@/lib/employees-store";

export function fmtDateTime(d: string) {
  if (!d) return "—";
  try {
    const dt = new Date(d);
    return `${dt.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })} - ${dt.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: true })}`;
  } catch { return d; }
}

export function downloadCsvTemplate() {
  const row = CSV_HEADERS.join(",");
  const example = `"Mohammed Al-Rashidy","+20 101 234 5678","Residential","Looking for 3-bed in New Capital","3,500,000 EGP","Facebook Ad","${todayISO()}","Interested in compound"`;
  const blob = new Blob([row + "\n" + example], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "leads-template.csv";
  a.click();
}

export function parseCsv(text: string): Record<string, string>[] {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map(h => h.replace(/"/g, "").trim());
  return lines.slice(1).map(line => {
    const values: string[] = [];
    let cur = "", inQ = false;
    for (const ch of line) {
      if (ch === '"') inQ = !inQ;
      else if (ch === "," && !inQ) { values.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    values.push(cur.trim());
    return Object.fromEntries(headers.map((h, i) => [h, values[i] ?? ""]));
  });
}

export function avatarColor(name: string) {
  // 700 shades: white initials stay ≥ 4.5:1 (Phase 8 B1; the 600s failed for sky, emerald, amber, cyan).
  const palette = ["bg-teal-700","bg-sky-700","bg-brand-700","bg-amber-700","bg-rose-700","bg-emerald-700","bg-cyan-700","bg-blue-700"];
  return palette[(name.charCodeAt(0) + (name.charCodeAt(1) || 0)) % palette.length];
}

export function isLRNote(c: string) { return c.startsWith("[LR]") || c.startsWith("[LR:"); }

export function parseLRNote(c: string): { stars: number; text: string } {
  const m = c.match(/^\[LR:(\d)\]([\s\S]*)/);
  if (m) return { stars: parseInt(m[1]), text: m[2] };
  return { stars: 0, text: c.replace(/^\[LR\]/, "") };
}

export function deriveLeadsIdentity(empId: string, empName: string, empRole: string): LeadsIdentity {
  const emp = loadEmployees().find(e => e.id === empId);
  const role = emp?.role ?? empRole;
  const isMarketing = isMarketingRole(role);
  let savedTeam: LeadTeam = "Marketing Organic";
  try {
    const raw = localStorage.getItem("opshub_leads_identity");
    if (raw) {
      const cached = JSON.parse(raw) as LeadsIdentity;
      if (cached.employeeId === empId && cached.team) savedTeam = cached.team;
    }
  } catch { /* ignore */ }
  const identity: LeadsIdentity = {
    employeeId: empId,
    employeeName: empName,
    employeeRole: role,
    team: isMarketing ? savedTeam : "Marketing Organic",
    isFullAccess: isFullAccessRole(role),
    isManager: isManagerRole(role),
    isMarketing,
    isSales: isSalesRole(role),
  };
  saveLeadsIdentity(identity);
  return identity;
}
