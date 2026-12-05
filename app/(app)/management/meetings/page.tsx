import { redirect } from "next/navigation";

// Duplicate route. All meetings live in Client Lifecycle › All Meetings.
export default function Page() {
  redirect("/client-lifecycle?tab=meetings");
}
