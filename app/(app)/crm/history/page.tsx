import { redirect } from "next/navigation";
// /crm/history is now the History tab of Daily Tasks
export default function CRMHistoryPage() { redirect("/crm/tasks?tab=history"); }
