// Resolves the base URL used in outbound links (welcome, exam, apply).
// Prefers NEXT_PUBLIC_APP_URL; falls back to window.location.origin on the client.
// In production, a missing env variable logs a single warning so the fallback is visible in the browser console.

let warned = false;

export function getAppBaseUrl(): string {
  const env = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (env) return env.replace(/\/+$/, "");

  if (typeof window !== "undefined") {
    if (process.env.NODE_ENV === "production" && !warned) {
      warned = true;
      // eslint-disable-next-line no-console
      console.warn("[app-base-url] NEXT_PUBLIC_APP_URL is not set — falling back to window.location.origin.");
    }
    return window.location.origin.replace(/\/+$/, "");
  }

  // Server-side with nothing configured — return an empty string so callers can detect it.
  return "";
}
