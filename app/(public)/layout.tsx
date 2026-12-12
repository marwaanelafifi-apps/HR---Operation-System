/** Public and sign-in pages (no session needed): login, password pages, welcome link, job
 *  application and status, candidate exam. Phase 7 Step B gives them one shared frame here. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
