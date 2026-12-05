import { redirect } from "next/navigation";

// Legacy route (fake demo detail page). Employee records live in HR › Employees.
export default function Page() {
  redirect("/hr?tab=employees");
}
