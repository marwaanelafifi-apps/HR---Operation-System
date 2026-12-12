import { describe, expect, it } from "vitest";
import type { ChatMessage, Conversation } from "./chat-store";
import {
  attachmentError, canDeleteConversation, canDeleteMessage, canLeaveGroup, canManageGroup, canSend, chatDayLabel,
  composerShouldSend, conversationName, conversationPreview, convTimeLabel, groupMembersAfterEdit, groupMessages,
  lastMessageFields, readState, sendFailureText, unreadLabel, visibleConversations,
} from "./chat-view";

const NOW = new Date(2026, 11, 12, 15, 0); // Sat 12 Dec 2026, 3 PM Cairo

function msg(id: string, senderId: string, at: Date, readBy: string[] = [senderId]): ChatMessage {
  return { id, conversationId: "c1", senderId, senderName: senderId === "me" ? "Me Person" : "Nour Adel", text: id, sentAt: at.toISOString(), readBy };
}

const dm: Conversation = {
  id: "c1", kind: "direct", name: "", createdAt: "2026-12-01T08:00:00.000Z", createdById: "me", createdByName: "Me Person",
  members: [{ id: "me", name: "Me Person" }, { id: "nour", name: "Nour Adel" }],
  lastMessageAt: "2026-12-12T10:00:00.000Z", lastMessageText: "See you", lastMessageSenderId: "nour",
};
const group: Conversation = {
  id: "g1", kind: "group", name: "Sales Team", createdAt: "2026-12-02T08:00:00.000Z", createdById: "me", createdByName: "Me Person",
  members: [{ id: "me", name: "Me Person" }, { id: "nour", name: "Nour Adel" }, { id: "omar", name: "Omar Nasser" }],
  lastMessageAt: "2026-12-11T10:00:00.000Z", lastMessageText: "", lastMessageSenderId: "omar",
};
const other: Conversation = { ...dm, id: "x", members: [{ id: "a", name: "A" }, { id: "b", name: "B" }] };

describe("chat: grouping", () => {
  it("splits by local day and groups one sender within 5 minutes", () => {
    const days = groupMessages([
      msg("m1", "nour", new Date(2026, 11, 11, 23, 58)),
      msg("m2", "nour", new Date(2026, 11, 12, 0, 1)), // next day: new group even within 5 min
      msg("m3", "nour", new Date(2026, 11, 12, 0, 4)),
      msg("m4", "nour", new Date(2026, 11, 12, 0, 10)), // 6 min gap: new run
      msg("m5", "me", new Date(2026, 11, 12, 0, 11)),
    ], "me", NOW);
    expect(days.map(d => d.label)).toEqual(["Yesterday", "Today"]);
    expect(days[1].runs.map(r => r.messages.map(m => m.id))).toEqual([["m2", "m3"], ["m4"], ["m5"]]);
    expect(days[1].runs[2].mine).toBe(true);
  });
  it("labels older days with weekday and year", () => {
    expect(chatDayLabel("2026-12-05", NOW)).toBe("Sat, Dec 5, 2026");
    expect(chatDayLabel("2026-12-12", NOW)).toBe("Today");
  });
});

describe("chat: list", () => {
  it("names, previews and orders the viewer's conversations", () => {
    expect(conversationName(dm, "me")).toBe("Nour Adel");
    expect(conversationName(group, "me")).toBe("Sales Team");
    expect(conversationPreview(dm, "me")).toBe("See you");
    expect(conversationPreview({ ...dm, lastMessageSenderId: "me" }, "me")).toBe("You: See you");
    expect(conversationPreview(group, "me")).toBe("Omar: Attachment");
    expect(conversationPreview({ ...dm, lastMessageAt: undefined }, "me")).toBe("No messages yet");
    expect(visibleConversations([group, other, dm], "me").map(c => c.id)).toEqual(["c1", "g1"]);
  });
  it("searches names, members and the last message", () => {
    expect(visibleConversations([group, dm], "me", "omar").map(c => c.id)).toEqual(["g1"]);
    expect(visibleConversations([group, dm], "me", "see you").map(c => c.id)).toEqual(["c1"]);
    expect(visibleConversations([group, dm], "me", "sales").map(c => c.id)).toEqual(["g1"]);
  });
  it("time labels", () => {
    expect(convTimeLabel(new Date(2026, 11, 12, 9, 5).toISOString(), NOW)).toBe("9:05 AM");
    expect(convTimeLabel(new Date(2026, 11, 11, 9, 5).toISOString(), NOW)).toBe("Yesterday");
    expect(convTimeLabel(new Date(2026, 11, 8, 9, 5).toISOString(), NOW)).toBe("Tue");
    expect(convTimeLabel(new Date(2026, 10, 30, 9, 5).toISOString(), NOW)).toBe("Nov 30");
    expect(unreadLabel(3)).toBe("3");
    expect(unreadLabel(12)).toBe("9+");
  });
});

describe("chat: read state and composer", () => {
  it("read only when every other member has read it", () => {
    expect(readState(msg("m", "me", NOW, ["me", "nour"]), dm, "me")).toBe("read");
    expect(readState(msg("m", "me", NOW, ["me", "nour"]), group, "me")).toBe("sent");
  });
  it("Enter sends, Shift+Enter and IME composition do not", () => {
    expect(composerShouldSend({ key: "Enter", shiftKey: false })).toBe(true);
    expect(composerShouldSend({ key: "Enter", shiftKey: true })).toBe(false);
    expect(composerShouldSend({ key: "Enter", shiftKey: false, isComposing: true })).toBe(false);
    expect(canSend("  ", false)).toBe(false);
    expect(canSend("", true)).toBe(true);
  });
  it("refuses files over 2 MB with the size", () => {
    expect(attachmentError(1024)).toBeNull();
    expect(attachmentError(3 * 1024 * 1024)).toBe("That file is 3.0 MB; the limit is 2 MB.");
  });
});

describe("chat: Phase 7 A2 group rights", () => {
  const ceo = { id: "karim", role: "CEO / Owner" };
  it("the creator or a CEO / Owner manages a group; other members cannot", () => {
    expect(canManageGroup(group, { id: "me", role: "Broker" })).toBe(true);
    expect(canManageGroup(group, ceo)).toBe(true);
    expect(canManageGroup(group, { id: "nour", role: "Sales Manager" })).toBe(false);
    expect(canManageGroup(group, { id: "", role: "Broker" })).toBe(false);
    expect(canManageGroup(dm, { id: "me", role: "Broker" })).toBe(false);
  });
  it("other members leave; the creator does not (deletes instead)", () => {
    expect(canLeaveGroup(group, "nour")).toBe(true);
    expect(canLeaveGroup(group, "me")).toBe(false);
    expect(canLeaveGroup(group, "stranger")).toBe(false);
    expect(canLeaveGroup(dm, "nour")).toBe(false);
  });
  it("delete: either member of a direct chat; a group only by those who manage it", () => {
    expect(canDeleteConversation(dm, { id: "nour", role: "Broker" })).toBe(true);
    expect(canDeleteConversation(dm, { id: "omar", role: "Broker" })).toBe(false);
    expect(canDeleteConversation(group, { id: "nour", role: "Broker" })).toBe(false);
    expect(canDeleteConversation(group, ceo)).toBe(true);
  });
  it("an edit keeps the creator and the editor in the group", () => {
    const ids = groupMembersAfterEdit(group, [{ id: "omar", name: "Omar Nasser" }], { id: "karim", name: "Karim Mansour" }).map(m => m.id);
    expect(ids.sort()).toEqual(["karim", "me", "omar"]);
    expect(groupMembersAfterEdit(group, [{ id: "nour", name: "Nour Adel" }], { id: "me", name: "Me Person" }).map(m => m.id)).toEqual(["me", "nour"]);
  });
});

describe("chat: Phase 7 A5 messages", () => {
  it("only your own messages can be deleted", () => {
    const m = msg("m1", "me", NOW);
    expect(canDeleteMessage(m, "me")).toBe(true);
    expect(canDeleteMessage(m, "nour")).toBe(false);
    expect(canDeleteMessage(m, "")).toBe(false);
  });
  it("the last-message line follows a delete", () => {
    const a = msg("a", "nour", new Date(2026, 11, 12, 9, 0));
    const b = msg("b", "me", new Date(2026, 11, 12, 9, 5));
    expect(lastMessageFields([a, b])).toEqual({ lastMessageAt: b.sentAt, lastMessageText: "b", lastMessageSenderId: "me" });
    expect(lastMessageFields([a])).toEqual({ lastMessageAt: a.sentAt, lastMessageText: "a", lastMessageSenderId: "nour" });
    expect(lastMessageFields([])).toEqual({ lastMessageAt: undefined, lastMessageText: undefined, lastMessageSenderId: undefined });
  });
  it("a failed save says why and that the draft is kept", () => {
    expect(sendFailureText(false)).toMatch(/^Not sent: this browser's storage is full\./);
    expect(sendFailureText(false)).toMatch(/still in the box below/);
    expect(sendFailureText(true)).toMatch(/smaller file/);
  });
});
