import { redirect } from "next/navigation";

// Legacy route — redirects to the employee's profile page.
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/profile?employeeId=${encodeURIComponent(id)}`);
}
