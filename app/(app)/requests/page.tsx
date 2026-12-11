import { Suspense } from "react";
import { MyRequestsWorkspace } from "@/components/requests/my-requests-workspace";

export default function MyRequestsPage() {
  // The workspace reads ?tab= with useSearchParams, which needs a Suspense boundary.
  return <Suspense fallback={null}><MyRequestsWorkspace /></Suspense>;
}
