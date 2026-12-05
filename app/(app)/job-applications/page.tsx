import { redirect } from "next/navigation";

// Job Applications moved under HR Management > Recruitment.
// Kept as a redirect so existing bookmarks and inbound links keep working.
export default function JobApplicationsPage() {
  redirect("/hr?tab=recruitment");
}
