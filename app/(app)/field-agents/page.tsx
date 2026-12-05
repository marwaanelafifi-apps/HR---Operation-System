import { redirect } from "next/navigation";

// Legacy route (fake field-agent list). Live meetings are in Client Lifecycle › All Meetings.
export default function Page() {
  redirect("/client-lifecycle?tab=meetings");
}
