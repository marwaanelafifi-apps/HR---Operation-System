import { Suspense } from "react";
import { FinanceWorkspace } from "@/components/finance-workspace";

export default function FinancePage() {
  // FinanceWorkspace reads ?tab= with useSearchParams, which needs a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <FinanceWorkspace />
    </Suspense>
  );
}
