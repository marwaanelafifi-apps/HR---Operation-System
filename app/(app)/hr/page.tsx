import { Suspense } from "react";
import { HRWorkspace } from "@/components/hr-workspace";

export default function HRPage() {
  // HRWorkspace reads ?tab= with useSearchParams, which needs a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <HRWorkspace />
    </Suspense>
  );
}
