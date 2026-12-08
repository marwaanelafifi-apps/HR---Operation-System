import { describe, expect, it } from "vitest";
import { validateMapsLink, validateMeetingForm, validatePhone, type MeetingFormValues } from "./meeting-form";

const today = "2026-12-08";
const valid: MeetingFormValues = {
  clientName: "Walid Elbadry", clientNumber: "01011223344", date: today, time: "11:30",
  zone: "New Capital", projectName: "Midtown East Tower", meetingLocation: "https://maps.app.goo.gl/abc",
};

describe("validateMeetingForm", () => {
  it("accepts a complete request dated today (same-day meetings are allowed)", () => {
    expect(validateMeetingForm(valid, today)).toEqual({});
  });

  it("rejects a past date", () => {
    expect(validateMeetingForm({ ...valid, date: "2026-12-07" }, today).date).toMatch(/past/);
  });

  it("reports every missing field at once", () => {
    const errors = validateMeetingForm({ clientName: " ", clientNumber: "", date: "", time: "", zone: "", projectName: "", meetingLocation: "" }, today);
    expect(Object.keys(errors).sort()).toEqual(["clientName", "clientNumber", "date", "meetingLocation", "projectName", "time", "zone"]);
  });

  it("requires a zone", () => {
    expect(validateMeetingForm({ ...valid, zone: "" }, today)).toEqual({ zone: "Choose the zone the meeting is in." });
  });
});

describe("field validators", () => {
  it("phone: required and at least 7 digits", () => {
    expect(validatePhone("")).toMatch(/Enter/);
    expect(validatePhone("012-34")).toMatch(/too short/);
    expect(validatePhone("0101 122 3344")).toBeNull();
  });

  it("maps link: Google Maps hosts only", () => {
    expect(validateMapsLink("https://maps.google.com/?q=1")).toBeNull();
    expect(validateMapsLink("https://www.google.com/maps/place/X")).toBeNull();
    expect(validateMapsLink("https://maps.app.goo.gl/abc")).toBeNull();
    expect(validateMapsLink("https://example.com/map")).toMatch(/Google Maps link/);
    expect(validateMapsLink("not a link")).toMatch(/valid link/);
    expect(validateMapsLink("")).toMatch(/Paste/);
  });
});
