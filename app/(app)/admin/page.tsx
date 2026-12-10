import { Suspense } from "react";
import { AdminPanel } from "@/components/admin/admin-panel";

export default function AdminPage() {
  // AdminPanel reads ?tab= with useSearchParams, which needs a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <AdminPanel />
    </Suspense>
  );
}
