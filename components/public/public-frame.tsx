"use client";

import { useEffect, type ReactNode } from "react";
import Image from "next/image";
import mark from "@/app/icon.png";
import { PRODUCT_NAME } from "@/lib/brand";
import { SupportContact } from "./support-contact";

/**
 * The one frame of every public and sign-in page: brand header, centred content, a footer with
 * the support contact and a short privacy note. Light or dark follows the device setting
 * (there is no signed-in person whose theme could be remembered).
 */
export function PublicFrame({ children }: { children: ReactNode }) {
  usePublicTheme();
  return (
    <div className="flex min-h-dvh flex-col bg-surface-page text-primary">
      <PublicHeader />
      <main id="main-content" className="flex flex-1 flex-col px-4 pb-10 pt-6 sm:px-6 sm:pt-10">
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}

export function PublicHeader({ className = "" }: { className?: string }) {
  return (
    <header className={`border-b border-muted bg-surface-card ${className}`}>
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-2.5 px-4 sm:px-6">
        <Image src={mark} alt="" width={28} height={28} priority className="h-7 w-7" />
        <span className="text-[15px] font-semibold tracking-tight text-primary">{PRODUCT_NAME}</span>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-muted bg-surface-card">
      <div className="mx-auto grid w-full max-w-5xl gap-2 px-4 py-5 text-[13px] leading-5 text-secondary sm:grid-cols-2 sm:gap-6 sm:px-6">
        <p><SupportContact /></p>
        <p className="text-muted sm:text-right">
          Your details are used only by {PRODUCT_NAME.replace(/ OpsHub$/, "")} for sign-in and hiring. Prototype: they are kept in this browser.
        </p>
      </div>
    </footer>
  );
}

/** Follows the device's light / dark setting while a public page is open. */
export function usePublicTheme() {
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => document.documentElement.classList.toggle("dark", mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
}
