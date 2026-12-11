"use client";

import { cn } from "@/lib/utils";
import { LeadAskBanner } from "./lead-ask-banner";
import { FloatingChat } from "./floating-chat";

/**
 * What floats over pages. The chats panel opens from the top bar's Chats button and hangs
 * under the top bar (no launcher sits over page content any more). The Lead Ask banner keeps
 * the bottom-right corner, above the mobile bottom nav when there is one, below page dialogs
 * (z-40 < z-50); the shell's content padding keeps the last row of every page clear of it.
 * While the chats panel is open the banner steps aside.
 */
export function FloatingDock({ aboveBottomNav, chatOpen, onChatOpenChange }: {
  aboveBottomNav: boolean;
  chatOpen: boolean;
  onChatOpenChange: (open: boolean) => void;
}) {
  return (
    <>
      <div className="fixed right-4 top-[4.5rem] z-40 sm:right-6">
        <FloatingChat open={chatOpen} onOpenChange={onChatOpenChange} />
      </div>
      <div
        className={cn(
          "pointer-events-none fixed right-4 z-40 flex flex-col items-end gap-3 sm:right-6 [&>*]:pointer-events-auto",
          aboveBottomNav ? "bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6" : "bottom-4 sm:bottom-6",
        )}
      >
        <LeadAskBanner hideBanner={chatOpen} />
      </div>
    </>
  );
}
