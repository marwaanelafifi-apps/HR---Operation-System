import { Suspense } from "react";
import { OfficeSuppliesWorkspace } from "@/components/office-supplies-workspace";

export default function OfficeSuppliesPage() {
  return (
    <Suspense fallback={null}>
      <OfficeSuppliesWorkspace />
    </Suspense>
  );
}
