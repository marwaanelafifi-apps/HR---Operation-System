"use client";

import * as SwitchPrimitive from "@radix-ui/react-switch";
import { type ComponentPropsWithoutRef, forwardRef } from "react";
import { cn } from "@/lib/utils";

export const Switch = forwardRef<
  HTMLButtonElement,
  ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitive.Root
    className={cn(
      // Off: an outlined track with a smaller thumb; on: a filled track. Both use the control tokens
      // (≥ 3:1 on every surface, light and dark), so the state never depends on a faint grey.
      "peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2",
      "transition-colors duration-fast",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2",
      "disabled:cursor-not-allowed disabled:opacity-50",
      "data-[state=checked]:border-control-on data-[state=checked]:bg-control-on",
      "data-[state=unchecked]:border-control-off data-[state=unchecked]:bg-surface-card",
      className,
    )}
    {...props}
    ref={ref}
  >
    <SwitchPrimitive.Thumb
      className={cn(
        "pointer-events-none block rounded-full ring-0",
        "transition-[transform,width,height] duration-fast",
        "data-[state=checked]:h-4 data-[state=checked]:w-4 data-[state=checked]:translate-x-4 data-[state=checked]:bg-control-mark",
        "data-[state=unchecked]:h-2.5 data-[state=unchecked]:w-2.5 data-[state=unchecked]:translate-x-[3px] data-[state=unchecked]:bg-control-off",
      )}
    />
  </SwitchPrimitive.Root>
));
Switch.displayName = SwitchPrimitive.Root.displayName;
