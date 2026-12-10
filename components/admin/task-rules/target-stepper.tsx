"use client";

import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

/** − value + control for a daily target. Buttons are named after the target they change. */
export function TargetStepper({ id, label, value, min, max, unit, onChange }: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (n: number) => void;
}) {
  return (
    <div role="group" aria-labelledby={`${id}-label`} className="min-w-0">
      <p id={`${id}-label`} className="text-sm font-medium text-primary">{label}</p>
      <div className="mt-2 flex items-center gap-3">
        <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`Lower ${label.toLowerCase()}`}>
          <Minus className="h-4 w-4" aria-hidden />
        </Button>
        <output aria-live="polite" className="w-8 text-center text-2xl font-semibold tabular-nums text-primary">{value}</output>
        <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`Raise ${label.toLowerCase()}`}>
          <Plus className="h-4 w-4" aria-hidden />
        </Button>
      </div>
      <p className="mt-1.5 text-xs text-muted">{min}–{max} {unit}</p>
    </div>
  );
}
