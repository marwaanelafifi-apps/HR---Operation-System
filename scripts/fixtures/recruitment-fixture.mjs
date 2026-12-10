/**
 * Synthetic recruitment data for the screenshot harness and design reviews.
 * Every person, phone number and document here is invented.
 *
 * recruitmentFixture(now?) → { apps, links } in the shapes of lib/job-applications-store.ts,
 * ready to write to localStorage keys opshub_job_applications_v1 / opshub_job_app_links_v1.
 */

const svg = (w, h, body) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}`;

const PHOTO = svg(240, 240,
  `<rect width="240" height="240" fill="#cfe3df"/><circle cx="120" cy="92" r="46" fill="#5f8f87"/><rect x="48" y="150" width="144" height="90" rx="60" fill="#5f8f87"/>`);
const ID_FRONT = svg(428, 270,
  `<rect width="428" height="270" rx="14" fill="#e8efe9"/><rect x="24" y="60" width="110" height="140" rx="8" fill="#9fb8b2"/><rect x="160" y="70" width="220" height="14" rx="7" fill="#7a8f8a"/><rect x="160" y="104" width="180" height="12" rx="6" fill="#9fb0ab"/><rect x="160" y="134" width="200" height="12" rx="6" fill="#9fb0ab"/><rect x="160" y="200" width="240" height="18" rx="4" fill="#5f726d"/>`);
const ID_BACK = svg(428, 270,
  `<rect width="428" height="270" rx="14" fill="#e6ebef"/><rect x="24" y="40" width="380" height="12" rx="6" fill="#9aa7b3"/><rect x="24" y="70" width="320" height="12" rx="6" fill="#9aa7b3"/><rect x="24" y="100" width="350" height="12" rx="6" fill="#9aa7b3"/><rect x="24" y="190" width="380" height="40" rx="4" fill="#6f7d8a"/>`);
// Minimal valid one-page PDF.
const PDF = "data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iago8PC9UeXBlL0NhdGFsb2cvUGFnZXMgMiAwIFI+PgplbmRvYmoKMiAwIG9iago8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PgplbmRvYmoKMyAwIG9iago8PC9UeXBlL1BhZ2UvUGFyZW50IDIgMCBSL01lZGlhQm94WzAgMCA2MTIgNzkyXT4+CmVuZG9iagp0cmFpbGVyCjw8L1Jvb3QgMSAwIFI+PgolJUVPRgo=";

export function recruitmentFixture(now = new Date()) {
  const day = 86400e3;
  const at = (days, h = 10, m = 0) => { const d = new Date(now.getTime() + days * day); d.setHours(h, m, 0, 0); return d.toISOString(); };
  const date = days => { const d = new Date(now.getTime() + days * day); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  const links = [
    { token: "app_fixture_sales_open", jobTitle: "Senior Property Consultant", createdById: "karim-mansour", createdByName: "Karim Mansour", createdAt: at(-30), expiresAt: at(20), maxSubmissions: null, active: true },
    { token: "app_fixture_mkt_soon", jobTitle: "Marketing Specialist", createdById: "karim-mansour", createdByName: "Karim Mansour", createdAt: at(-12), expiresAt: at(1, 18), maxSubmissions: 25, active: true },
    { token: "app_fixture_ops_expired", jobTitle: "Operations Coordinator", createdById: "karim-mansour", createdByName: "Karim Mansour", createdAt: at(-45), expiresAt: at(-3), maxSubmissions: 10, active: true },
    { token: "app_fixture_fin_off", jobTitle: "Junior Accountant", createdById: "karim-mansour", createdByName: "Karim Mansour", createdAt: at(-60), expiresAt: null, maxSubmissions: null, active: false },
  ];

  const base = (id, over) => ({
    id, linkToken: "app_fixture_sales_open",
    fullName: "", email: "", phone: "", birthDate: "1996-04-12", gender: "Male", maritalStatus: "Single",
    militaryStatus: "Completed", address: "New Cairo, Cairo",
    jobTitle: "Senior Property Consultant", yearsOfExperience: 3, isFreelance: false,
    qualification: "Bachelor", university: "Cairo University", gpa: "3.1",
    certificates: "", hobbies: "", workExperience: [], howDidYouHear: "LinkedIn",
    status: "New", interviews: [], exams: [], managerNotes: "", finalFeedback: "",
    approvalRequired: false, commLog: [], submittedAt: at(-2), updatedAt: at(-2),
    ...over,
  });

  const apps = [
    base("japp_fx_omar01RA7Q2K1M", {
      fullName: "Omar Fathy Abdelrahman", email: "omar.fathy@example.com", phone: "01012345678",
      photoData: PHOTO, idFrontData: ID_FRONT, idBackData: ID_BACK, cvFileName: "Omar_Fathy_CV.pdf", cvData: PDF,
      yearsOfExperience: 6, gpa: "3.4", qualification: "Bachelor", university: "Ain Shams University",
      certificates: "Certified Real Estate Broker (2021), Advanced Negotiation (2022)", hobbies: "Squash, reading",
      howDidYouHear: "LinkedIn", status: "Interview Done", screeningScore: 4, screeningDecision: "pass",
      approvalRequired: true, approvedBy: "Karim Mansour", approvedAt: at(-9),
      managerNotes: "Strong closer; asked about commission structure. Check references from Palm Hills.",
      workExperience: [
        { companyName: "Palm Hills Developments", jobTitle: "Property Consultant", from: "2021-03", to: "Present", responsibilities: "Primary sales for New Cairo compounds; 42 units closed in 2025." },
        { companyName: "Coldwell Banker Egypt", jobTitle: "Junior Sales Agent", from: "2019-01", to: "2021-02", responsibilities: "Resale listings, client viewings, CRM follow-ups." },
        { companyName: "Vodafone Egypt", jobTitle: "Call Center Agent", from: "2018-06", to: "2018-12", responsibilities: "Inbound customer care." },
      ],
      interviews: [
        { id: "int_fx_1", date: date(-6), time: "11:00", interviewerId: "omar-nasser", interviewerName: "Omar Nasser", round: 1, feedback: "Confident, knows the New Cairo market well. Needs coaching on objection handling.", result: "Passed", rating: 4, recommendation: "Hire", completedAt: at(-6, 12) },
        { id: "int_fx_2", date: date(-2), time: "14:30", interviewerId: "karim-mansour", interviewerName: "Karim Mansour", round: 2, feedback: "", result: "Pending", rescheduledFrom: { date: date(-3), time: "13:00" } },
      ],
      exams: [
        { id: "exam_fx_1", token: "exam_fixture_omar", title: "Sales aptitude test", instructions: "Answer all questions in your own words.", questions: [{ question: "How do you handle a client who wants a discount?", answer: "I explain the payment plan value first…" }, { question: "Describe your best deal.", answer: "A 3-bedroom in Fifth Settlement…" }], scheduledAt: at(-4, 10), candidateStartedAt: at(-4, 10, 5), candidateSubmittedAt: at(-4, 10, 40), score: "17/20", notes: "", lockEnabled: true, allowedExits: 1, violations: [{ at: at(-4, 10, 12), type: "window_blur" }] },
      ],
      commLog: [
        { id: "cl_fx_1", type: "interview_invite", label: "Interview invite — round 1", sentAt: at(-8), sentByName: "Karim Mansour" },
        { id: "cl_fx_2", type: "exam_link", label: "Exam link sent", sentAt: at(-5), sentByName: "Karim Mansour" },
        { id: "cl_fx_3", type: "milestone", label: "Interview round 1 completed — Passed", sentAt: at(-6, 12), sentByName: "Omar Nasser" },
      ],
      submittedAt: at(-11), updatedAt: at(-2),
    }),
    base("japp_fx_sara02TQ8W3N5B", {
      fullName: "Sara Mahmoud Ibrahim", email: "sara.mahmoud@example.com", phone: "01198765432", gender: "Female", militaryStatus: undefined,
      maritalStatus: "Married", jobTitle: "Marketing Specialist", linkToken: "app_fixture_mkt_soon", yearsOfExperience: 4,
      qualification: "Master", university: "AUC", gpa: "3.7", howDidYouHear: "Facebook", status: "Accepted",
      screeningScore: 5, screeningDecision: "pass", agreedSalary: 18000, startDate: date(9), finalFeedback: "Excellent portfolio.",
      photoData: PHOTO, cvFileName: "Sara_Mahmoud_Portfolio.pdf", cvData: PDF,
      workExperience: [{ companyName: "Nawy", jobTitle: "Digital Marketing Executive", from: "2022-02", to: "Present", responsibilities: "Paid social campaigns, lead quality reporting." }],
      interviews: [{ id: "int_fx_3", date: date(-10), time: "10:00", interviewerId: "karim-mansour", interviewerName: "Karim Mansour", round: 1, feedback: "Great fit.", result: "Passed", rating: 5, recommendation: "Hire", completedAt: at(-10, 11) }],
      commLog: [{ id: "cl_fx_4", type: "acceptance", label: "Acceptance message sent", sentAt: at(-1), sentByName: "Karim Mansour" }],
      submittedAt: at(-16), updatedAt: at(-1),
    }),
    base("japp_fx_mona03HD4J9P2C", { fullName: "Mona Adel Saeed", email: "mona.adel@example.com", phone: "01234567890", gender: "Female", militaryStatus: undefined, yearsOfExperience: "Fresh", qualification: "Bachelor", gpa: "", status: "New", howDidYouHear: "Referral", submittedAt: at(0, 9) }),
    base("japp_fx_youssef04KL5M8V", { fullName: "Youssef Hany Gamal", email: "youssef.hany@example.com", phone: "01555667788", status: "Under Review", screeningScore: 3, screeningDecision: "hold", yearsOfExperience: 2, submittedAt: at(-3) }),
    base("japp_fx_nour05XC2V7B1Z", { fullName: "Nour El-Din Tarek", email: "nour.tarek@example.com", phone: "01066778899", status: "Interview Scheduled", screeningScore: 4, screeningDecision: "pass", yearsOfExperience: 5,
      interviews: [{ id: "int_fx_4", date: date(2), time: "12:00", interviewerId: "omar-nasser", interviewerName: "Omar Nasser", round: 1, feedback: "", result: "Pending" }], submittedAt: at(-5) }),
    base("japp_fx_hana06PL9K3J7D", { fullName: "Hana Mostafa Ali", email: "hana.m@example.com", phone: "01122334455", gender: "Female", militaryStatus: undefined, jobTitle: "Operations Coordinator", linkToken: "app_fixture_ops_expired", status: "Exam Scheduled", yearsOfExperience: 1,
      exams: [{ id: "exam_fx_2", token: "exam_fixture_hana", title: "Operations case study", instructions: "", questions: [{ question: "Plan a site visit schedule for 5 brokers." }], scheduledAt: at(1, 11), notes: "", lockEnabled: true, allowedExits: 1, violations: [] }], submittedAt: at(-7) }),
    base("japp_fx_ahmed07QW1E4R6T", { fullName: "Ahmed Samir Fouad", email: "ahmed.samir@example.com", phone: "01277889900", status: "Rejected", screeningScore: 1, screeningDecision: "reject", rejectedReason: "Experience does not match the role.", yearsOfExperience: 0, submittedAt: at(-20), updatedAt: at(-18) }),
    base("japp_fx_layla08ZX3C5V8B", { fullName: "Laila Hossam Kamal", email: "laila.h@example.com", phone: "01011223344", gender: "Female", militaryStatus: undefined, status: "Second Interview", screeningScore: 4, screeningDecision: "pass", yearsOfExperience: 7, howDidYouHear: "Wuzzuf",
      interviews: [{ id: "int_fx_5", date: date(-4), time: "10:00", interviewerId: "omar-nasser", interviewerName: "Omar Nasser", round: 1, feedback: "Good.", result: "Passed", rating: 4, recommendation: "Hold", completedAt: at(-4, 11) }], submittedAt: at(-9) }),
  ];

  return { apps, links };
}
