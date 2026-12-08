// Validation for the outside-meeting request form. Pure: tested in meeting-form.test.ts.

export type MeetingFormValues = {
  clientName: string;
  clientNumber: string;
  date: string;
  time: string;
  zone: string;
  projectName: string;
  meetingLocation: string;
};

export type MeetingFormErrors = Partial<Record<keyof MeetingFormValues, string>>;

export function validatePhone(localNumber: string): string | null {
  if (!localNumber.trim()) return "Enter the client's mobile number.";
  if (localNumber.replace(/\D/g, "").length < 7) return "This number is too short. Include the full mobile number.";
  return null;
}

export function validateMapsLink(url: string): string | null {
  if (!url.trim()) return "Paste the Google Maps link for the meeting place.";
  try {
    const host = new URL(url.trim()).hostname.replace(/^www\./, "");
    if (["google.com", "maps.google.com", "maps.app.goo.gl", "goo.gl", "maps.googleapis.com"].includes(host) || host.endsWith(".google.com")) return null;
    return "Use a Google Maps link (maps.google.com or maps.app.goo.gl).";
  } catch {
    return "This isn't a valid link. Copy it from Google Maps → Share.";
  }
}

/** Every problem at once, keyed by field. Same-day meetings are allowed: the earliest date is `today`. */
export function validateMeetingForm(f: MeetingFormValues, today: string): MeetingFormErrors {
  const e: MeetingFormErrors = {};
  if (!f.clientName.trim()) e.clientName = "Enter the client's name.";
  const phone = validatePhone(f.clientNumber);
  if (phone) e.clientNumber = phone;
  if (!f.date) e.date = "Pick the meeting date.";
  else if (f.date < today) e.date = "The date can't be in the past. Pick today or later.";
  if (!/^\d{2}:\d{2}$/.test(f.time)) e.time = "Pick the meeting time.";
  if (!f.zone) e.zone = "Choose the zone the meeting is in.";
  if (!f.projectName.trim()) e.projectName = "Enter the project name.";
  const maps = validateMapsLink(f.meetingLocation);
  if (maps) e.meetingLocation = maps;
  return e;
}

/** Field order on screen, used to focus the first invalid field. */
export const MEETING_FORM_FIELDS: (keyof MeetingFormValues)[] = ["clientName", "clientNumber", "date", "time", "zone", "projectName", "meetingLocation"];
