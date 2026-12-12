import { PublicFrame } from "@/components/public/public-frame";

/** Public and sign-in pages (no session needed): login, password pages, welcome link, job
 *  application and status, candidate exam. One frame: brand header, content, support footer. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <PublicFrame>{children}</PublicFrame>;
}
