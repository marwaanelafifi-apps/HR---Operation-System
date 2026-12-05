import { redirect } from "next/navigation";

// Legacy route (fake meeting detail). Meeting details open from the /meetings list.
export default function Page() {
  redirect("/meetings");
}
