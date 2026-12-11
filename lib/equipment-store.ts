// Equipment assigned to an employee (Employee Profile › Equipment). Moved out of
// components/employee-profile.tsx unchanged (AUDIT M-6): same localStorage key and event.

export type EquipmentItem = {
  id: string;
  employeeId: string;
  name: string;
  serialOrCode?: string;
  assignedAt: string;
  assignedBy: string;
  returnedAt?: string;
};

const EQ_KEY = "opshub_employee_equipment_v1";
const EQ_EVENT = "opshub-employee-equipment-changed";

/** Items the employee still holds (returned items are kept in storage but not listed). */
export function loadEquipment(employeeId: string): EquipmentItem[] {
  try {
    const all = JSON.parse(typeof window !== "undefined" ? (localStorage.getItem(EQ_KEY) ?? "[]") : "[]") as EquipmentItem[];
    return all.filter(e => e.employeeId === employeeId && !e.returnedAt);
  } catch { return []; }
}

export function addEquipmentItem(item: EquipmentItem) {
  try {
    const all = JSON.parse(localStorage.getItem(EQ_KEY) ?? "[]") as EquipmentItem[];
    localStorage.setItem(EQ_KEY, JSON.stringify([...all, item]));
    window.dispatchEvent(new Event(EQ_EVENT));
  } catch { /* unavailable */ }
}

export function markEquipmentReturned(id: string) {
  try {
    const all = JSON.parse(localStorage.getItem(EQ_KEY) ?? "[]") as EquipmentItem[];
    localStorage.setItem(EQ_KEY, JSON.stringify(
      all.map(e => e.id === id ? { ...e, returnedAt: new Date().toISOString() } : e),
    ));
    window.dispatchEvent(new Event(EQ_EVENT));
  } catch { /* unavailable */ }
}

export function onEquipmentChanged(cb: () => void): () => void {
  window.addEventListener(EQ_EVENT, cb);
  return () => window.removeEventListener(EQ_EVENT, cb);
}
