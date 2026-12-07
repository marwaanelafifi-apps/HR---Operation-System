"use client";

import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function StarRating({ value, onChange, size = 16 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map(i => (
        <button
          key={i}
          onClick={() => onChange?.(value === i ? 0 : i)}
          className={cn("transition", onChange ? "cursor-pointer hover:scale-110" : "cursor-default")}
        >
          <Star
            style={{ width: size, height: size }}
            className={cn(i <= value ? "fill-amber-400 text-amber-400" : "text-slate-300 dark:text-slate-600")}
          />
        </button>
      ))}
    </div>
  );
}
