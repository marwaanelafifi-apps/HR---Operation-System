import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OpsHub",
  description: "Internal startup operations platform",
  viewport: "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en" suppressHydrationWarning><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" /></head><body>{children}</body></html>; }
