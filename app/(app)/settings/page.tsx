import { redirect } from "next/navigation";

// Legacy route: company location and schedule settings live in HR › Office & Schedule.
export default function Page() {
  redirect("/hr?tab=office-schedule");
}
