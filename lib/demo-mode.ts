// Demo mode (NEXT_PUBLIC_DEMO_MODE=true) enables prototype-only tools such as the identity
// switcher. Off by default. Next.js inlines NEXT_PUBLIC_* values at build time, so changing it
// requires a rebuild.

export function isDemoMode(value: string | undefined = process.env.NEXT_PUBLIC_DEMO_MODE): boolean {
  return value === "true";
}
