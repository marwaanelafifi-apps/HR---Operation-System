import { redirect } from "next/navigation";

// CRM Task Rules moved into Settings (Phase 6a).
export default function CRMSettingsPage() {
  redirect("/admin?tab=task-rules");
}
