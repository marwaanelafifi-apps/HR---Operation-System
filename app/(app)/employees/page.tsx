import { redirect } from "next/navigation";

// Legacy route (fake demo directory). The real employee list is HR › Employees.
export default function Page() {
  redirect("/hr?tab=employees");
}
