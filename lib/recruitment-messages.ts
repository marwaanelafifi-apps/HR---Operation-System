// WhatsApp / email texts sent to candidates from Recruitment. Pure, so the wording is locked by
// lib/recruitment-messages.test.ts. Change a message only on purpose.

import { timeLabel, toWhatsAppNumber } from "./format";
import type { Exam, JobApplication } from "./job-applications-store";
import { firstNameOf } from "./recruitment";

export const COMPANY = "B Investment";

/** api.whatsapp.com/send link; the phone part is left out when there is no number. */
export function waSendUrl(phone: string | undefined, text: string): string {
  const n = toWhatsAppNumber(phone);
  return `https://api.whatsapp.com/send?${n ? `phone=${n}&` : ""}text=${encodeURIComponent(text)}`;
}

/** wa.me link (used for the exam invite and the contact chip, as before). */
export function waMeUrl(phone: string | undefined, text: string): string {
  return `https://wa.me/${toWhatsAppNumber(phone) ?? ""}?text=${encodeURIComponent(text)}`;
}

const longDate = (date: string, time: string) =>
  new Date(`${date}T${time}`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const enDayMonth = (date: string) =>
  new Date(date + "T12:00:00").toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" });
const enShort = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" });

/** First-round (and "schedule interview" dialog) invite. */
export function interviewInviteText(app: Pick<JobApplication, "fullName" | "jobTitle">, date: string, time: string, round: number, officeName: string): string {
  const roundLabel = round > 1 ? ` (Round ${round})` : "";
  return [
    `Dear ${firstNameOf(app.fullName)},`,
    "",
    `We are pleased to invite you for an interview${roundLabel} for the ${app.jobTitle} position at ${COMPANY}.`,
    "",
    `📅 Date: ${longDate(date, time)}`,
    `🕐 Time: ${timeLabel(time)}`,
    `📍 Location: ${officeName}`,
    "",
    "Please confirm your attendance by replying to this message.",
    "",
    "Best regards,",
    `${COMPANY} HR Team`,
  ].join("\n");
}

/** Comm-log label for an invite sent from the schedule dialog. */
export function interviewInviteLogLabel(round: number, date: string, time: string): string {
  return `Round ${round} interview invite — ${enShort(date)} at ${timeLabel(time)}`;
}

/** Invite for a later round scheduled from the Interviews tab. */
export function nextRoundInviteText(app: Pick<JobApplication, "fullName" | "jobTitle">, round: number, date: string, time: string, interviewerName: string, officeName: string): string {
  return `Hi ${firstNameOf(app.fullName)},\n\nWe're confirming your Round ${round} interview for the ${app.jobTitle} position:\n\n📅 ${enDayMonth(date)}\n⏰ ${timeLabel(time)}\n👤 With: ${interviewerName}\n📍 ${officeName}\n\nPlease confirm your attendance. Looking forward to meeting you!`;
}

export function nextRoundInviteLogLabel(round: number, date: string, time: string): string {
  return `Round ${round} interview invite — ${enDayMonth(date)} at ${timeLabel(time)}`;
}

export function rescheduleText(app: Pick<JobApplication, "fullName" | "jobTitle">, round: number, date: string, time: string, officeName: string): string {
  return `Hi ${firstNameOf(app.fullName)},\n\nYour Round ${round} interview for ${app.jobTitle} has been rescheduled:\n\n📅 ${enDayMonth(date)}\n⏰ ${timeLabel(time)}\n📍 ${officeName}\n\nSorry for any inconvenience. Please confirm you can make the new time.`;
}

export function rescheduleLogLabel(round: number, date: string, time: string): string {
  return `Round ${round} reschedule notice — ${enDayMonth(date)} at ${timeLabel(time)}`;
}

export function cancelText(app: Pick<JobApplication, "fullName" | "jobTitle">, round: number): string {
  return `Hi ${firstNameOf(app.fullName)},\n\nWe regret to inform you that your Round ${round} interview for the ${app.jobTitle} position has been cancelled.\n\nWe will be in touch regarding next steps. Thank you for your understanding.`;
}

export function examInviteText(app: Pick<JobApplication, "fullName" | "jobTitle">, exam: Pick<Exam, "title" | "scheduledAt" | "token">, origin: string): string {
  const when = new Date(exam.scheduledAt);
  return [
    `Hello ${firstNameOf(app.fullName)},`,
    "",
    `You're invited to complete the "${exam.title}" assessment for the ${app.jobTitle} position.`,
    "",
    `Date: ${when.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`,
    `Time: ${timeLabel(exam.scheduledAt.slice(11, 16))}`,
    `Link: ${origin}/exam/${exam.token}`,
    "",
    "Please open the link and verify your identity with the same email or phone number you used in your application.",
  ].join("\n");
}

export function examLinkLogLabel(title: string, date: string): string {
  return `Exam link sent — "${title}" on ${enShort(date)}`;
}

/** Long form of an agreed start date, as it appears in the acceptance message. */
export function startDateLong(startDate: string): string | null {
  return startDate
    ? new Date(startDate + "T12:00:00").toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric" })
    : null;
}

export function acceptText(firstName: string, feedback: string, startDate: string): string {
  const start = startDateLong(startDate);
  return [
    `🎉 Congratulations, *${firstName}*!`,
    "",
    `We are pleased to inform you that your application to join *${COMPANY}* has been accepted.`,
    feedback.trim() ? feedback.trim() : `We look forward to welcoming you to the team.`,
    "",
    start
      ? `📅 Your first day is *${start}*. Please arrive at the office by 9:00 AM.`
      : "Our HR team will be in touch shortly with your start date and onboarding details.",
    "",
    `*${COMPANY} HR Team*`,
  ].join("\n");
}

export function rejectText(firstName: string, feedback: string): string {
  return [
    `Dear *${firstName}*,`,
    "",
    `Thank you for your interest in joining *${COMPANY}* and for taking the time to go through our application process.`,
    "",
    "After careful consideration, we regret to inform you that we will not be moving forward with your application at this time.",
    feedback.trim() ? `\n${feedback.trim()}\n` : "",
    "We appreciate your effort and wish you all the best in your future endeavours.",
    "",
    `*${COMPANY} HR Team*`,
  ].join("\n");
}

/** Greeting used by the WhatsApp button on the phone chip. */
export function contactGreetingText(app: Pick<JobApplication, "fullName" | "jobTitle">): string {
  return `Hello ${firstNameOf(app.fullName)}, this is the hiring team regarding your application for the ${app.jobTitle} position.`;
}

export function contactEmailHref(app: Pick<JobApplication, "fullName" | "jobTitle" | "email">): string {
  return `mailto:${app.email}?subject=${encodeURIComponent(`Your application for ${app.jobTitle}`)}&body=${encodeURIComponent(`Dear ${firstNameOf(app.fullName)},\n\n`)}`;
}
