"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { LeadAskBanner } from "./lead-ask-banner";
import { FloatingChat } from "./floating-chat";

/**
 * One bottom-right stack for everything that floats over pages: the Lead Ask banner sits above
 * the chat button, so they can never overlap each other. It sits above the mobile bottom nav when
 * there is one, below page dialogs (z-40 < z-50), and the shell's content padding keeps the last
 * row of every page clear of it. While the chat panel is open the banner steps aside.
 */
export function FloatingDock({ aboveBottomNav }: { aboveBottomNav: boolean }) {
  const [chatOpen, setChatOpen] = useState(false);
  return (
    <div
      className={cn(
        "pointer-events-none fixed right-4 z-40 flex flex-col items-end gap-3 sm:right-6 [&>*]:pointer-events-auto",
        aboveBottomNav ? "bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6" : "bottom-4 sm:bottom-6",
      )}
    >
      <LeadAskBanner hideBanner={chatOpen} />
      <FloatingChat onOpenChange={setChatOpen} />
    </div>
  );
}
