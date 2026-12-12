/**
 * Chat store against an in-memory localStorage (Phase 7): group rights (A2).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mem = new Map<string, string>();
let full = false;
const ls = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (full && k.startsWith("opshub_chat_messages")) throw new DOMException("QuotaExceededError", "QuotaExceededError");
    mem.set(k, v);
  },
  removeItem: (k: string) => { mem.delete(k); },
  clear: () => mem.clear(),
  key: (i: number) => [...mem.keys()][i] ?? null,
  get length() { return mem.size; },
};
vi.stubGlobal("localStorage", ls);
vi.stubGlobal("window", { localStorage: ls, dispatchEvent: () => true, addEventListener: () => undefined, removeEventListener: () => undefined });

const store = await import("./chat-store");

const me = { id: "omar", name: "Omar Nasser" };
const nour = { id: "nour", name: "Nour Adel" };
const ahmed = { id: "ahmed", name: "Ahmed Khalil" };

beforeEach(() => { mem.clear(); full = false; });

describe("chat store: Phase 7 A2 group rights", () => {
  it("only the creator or a CEO / Owner edits or deletes; others are refused", () => {
    const g = store.createGroupConversation("Sales", [nour, ahmed], me);
    expect(store.updateGroupConversation(g.id, "Renamed", g.members, { id: "nour", role: "Sales Manager" })).toBe(false);
    expect(store.loadConversations()[0].name).toBe("Sales");
    expect(store.updateGroupConversation(g.id, "Renamed", g.members, { id: "omar", role: "Broker" })).toBe(true);
    expect(store.loadConversations()[0].name).toBe("Renamed");
    expect(store.deleteConversation(g.id, { id: "nour", role: "Broker" })).toBe(false);
    expect(store.deleteConversation(g.id, { id: "karim", role: "CEO / Owner" })).toBe(true);
    expect(store.loadConversations()).toHaveLength(0);
  });
  it("a member leaves; the creator cannot", () => {
    const g = store.createGroupConversation("Sales", [nour, ahmed], me);
    expect(store.leaveGroup(g.id, "omar")).toBe(false);
    expect(store.leaveGroup(g.id, "nour")).toBe(true);
    expect(store.loadConversations()[0].members.map(m => m.id)).toEqual(["omar", "ahmed"]);
  });
  it("either member still deletes a direct chat", () => {
    const dm = store.createDirectConversation(me, nour);
    expect(store.deleteConversation(dm.id, { id: "nour", role: "Broker" })).toBe(true);
  });
});

