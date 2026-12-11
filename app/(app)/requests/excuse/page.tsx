import { redirect } from "next/navigation";

// Fallback only: next.config.ts redirects /requests/excuse before this renders
// (?tab=attendance → /attendance; anything else → /requests, query kept).
export default async function LegacyRequestsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tab = (await searchParams).tab;
  if (tab === "attendance") redirect("/attendance");
  redirect(typeof tab === "string" ? `/requests?tab=${encodeURIComponent(tab)}` : "/requests");
}
