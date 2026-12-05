// WhatsApp welcome-invite message for newly-onboarded employees.
// Keep WhatsApp formatting: *bold*, _italic_.

export type WelcomeLang = "en" | "ar";

const COMPANY = "B Investment";

export interface WelcomeMessageInput {
  firstName: string;
  jobTitle?: string;
  welcomeLink: string;
  lang?: WelcomeLang;
}

/** Builds the WhatsApp welcome message. When jobTitle is empty, the "as {jobTitle}" phrase is dropped cleanly. */
export function buildWelcomeMessage({ firstName, jobTitle, welcomeLink, lang = "en" }: WelcomeMessageInput): string {
  const first = (firstName || "").trim().split(/\s+/)[0] || firstName || "there";
  const title = (jobTitle || "").trim();

  if (lang === "ar") {
    const roleClause = title ? ` في وظيفة *${title}*` : "";
    return [
      `🎉 أهلاً بك في فريق ${COMPANY} يا *${first}*!`,
      "",
      `يسعدنا انضمامك إلينا${roleClause}. تم إنشاء ملفك الوظيفي، والخطوة التالية هي تفعيل حسابك.`,
      "",
      "*خطوات البدء:*",
      "١. افتح الرابط الشخصي أدناه",
      "٢. سجّل الدخول باستخدام البريد الإلكتروني أو رقم الهاتف الموجودين في طلبك",
      "٣. ستظهر بيانات الدخول على الشاشة، احتفظ بها في مكان آمن",
      "",
      "👇 رابطك الشخصي:",
      welcomeLink,
      "",
      "🔒 _من أجل حمايتك، يعمل هذا الرابط لمرة واحدة فقط._ إذا لم يفتح، ردّ على هذه الرسالة وسيرسل لك فريق الموارد البشرية رابطًا جديدًا.",
      "",
      "نتطلع للعمل معك!",
      `*فريق الموارد البشرية — ${COMPANY}*`,
    ].join("\n");
  }

  const roleClause = title ? ` as *${title}*` : "";
  return [
    `🎉 Welcome to the ${COMPANY} team, *${first}*!`,
    "",
    `We're delighted to have you join us${roleClause}. Your employee profile is ready, and the next step is to activate your account.`,
    "",
    "*How to get started:*",
    "1. Open your personal link below",
    "2. Verify using the email or phone number from your application",
    "3. Your login details will appear on screen. Please save them somewhere safe",
    "",
    "👇 Your personal link:",
    welcomeLink,
    "",
    "🔒 _For your security, this link works only once._ If it doesn't open, just reply to this message and our HR team will send you a new one.",
    "",
    "We look forward to working with you!",
    `*The ${COMPANY} HR Team*`,
  ].join("\n");
}
