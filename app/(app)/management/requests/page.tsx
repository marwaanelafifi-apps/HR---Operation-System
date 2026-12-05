import { redirect } from "next/navigation";

// Duplicate route. All client requests live in Client Lifecycle › All Requests.
export default function Page() {
  redirect("/client-lifecycle?tab=requests");
}
