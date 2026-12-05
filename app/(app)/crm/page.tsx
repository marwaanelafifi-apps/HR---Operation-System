import { redirect } from "next/navigation";

// Legacy route (unlinked duplicate of the CRM pages, removed). Daily Tasks is the CRM entry point.
export default function Page() {
  redirect("/crm/tasks");
}
