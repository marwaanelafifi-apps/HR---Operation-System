import { redirect } from "next/navigation";

// Legacy route (fake booking wizard). Client meetings are requested from /meetings.
export default function Page() {
  redirect("/meetings");
}
