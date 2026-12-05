import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OpsHub",
  description: "Internal startup operations platform",
};

// Pinch-zoom stays enabled (WCAG 1.4.4). Note: iOS zooms into inputs with text under 16px on focus;
// input sizing is handled with the typography tokens in Phase 3.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
