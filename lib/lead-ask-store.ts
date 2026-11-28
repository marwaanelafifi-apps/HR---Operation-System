const KEY = "opshub_lead_asks";
const EV  = "opshub_lead_asks_changed";

export type LeadAskResponse = {
  employeeId:   string;
  employeeName: string;
  answer:       "ready" | "not_ready";
  respondedAt:  string;
};

export type LeadAsk = {
  id:              string;
  message:         string;
  targetIds:       string[] | "all"; // "all" = every Broker-role employee
  createdById:     string;
  createdByName:   string;
  createdAt:       string;
  responses:       LeadAskResponse[];
  closed?:         boolean;
};

export function loadLeadAsks(): LeadAsk[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LeadAsk[]) : [];
  } catch { return []; }
}

function save(asks: LeadAsk[]) {
  localStorage.setItem(KEY, JSON.stringify(asks));
  window.dispatchEvent(new CustomEvent(EV));
}

export function addLeadAsk(data: Omit<LeadAsk, "id" | "responses">): LeadAsk {
  const ask: LeadAsk = { ...data, id: crypto.randomUUID(), responses: [] };
  save([...loadLeadAsks(), ask]);
  return ask;
}

export function respondToAsk(
  askId: string,
  employeeId: string,
  employeeName: string,
  answer: "ready" | "not_ready",
) {
  save(
    loadLeadAsks().map(a => {
      if (a.id !== askId) return a;
      if (a.responses.some(r => r.employeeId === employeeId)) return a;
      return {
        ...a,
        responses: [...a.responses, { employeeId, employeeName, answer, respondedAt: new Date().toISOString() }],
      };
    }),
  );
}

export function closeLeadAsk(askId: string) {
  save(loadLeadAsks().map(a => (a.id === askId ? { ...a, closed: true } : a)));
}

export function getPendingAskForEmployee(employeeId: string): LeadAsk | null {
  return (
    loadLeadAsks().find(a => {
      if (a.closed) return false;
      if (a.createdById === employeeId) return false; // creator never receives their own ask
      const targeted = a.targetIds === "all" || a.targetIds.includes(employeeId);
      const responded = a.responses.some(r => r.employeeId === employeeId);
      return targeted && !responded;
    }) ?? null
  );
}

export function getActiveAsk(): LeadAsk | null {
  return loadLeadAsks().find(a => !a.closed) ?? null;
}

export function onLeadAsksChanged(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EV, cb);
  return () => window.removeEventListener(EV, cb);
}
