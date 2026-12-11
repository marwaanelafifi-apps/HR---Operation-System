import { Suspense } from "react";
import { AttendanceWorkspace } from "@/components/attendance-workspace";

export default function Page() {
  // AttendanceWorkspace reads ?tab= with useSearchParams, which needs a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <AttendanceWorkspace />
    </Suspense>
  );
}
