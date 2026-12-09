"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { salespersonOptions, type FilterOption } from "@/lib/salesperson-filter";

/**
 * Salesperson filter for sales lists, on the Radix Select primitive.
 * "All salespeople" (value "all") always follows any `leading` options.
 */
export function SalespersonFilter({
  value,
  onChange,
  people,
  leading,
  ariaLabel = "Salesperson",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  people: ReadonlyArray<{ id: string; name: string }>;
  leading?: ReadonlyArray<FilterOption>;
  ariaLabel?: string;
  className?: string;
}) {
  const options = salespersonOptions(people, leading);
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={ariaLabel} className={cn("h-9 w-auto min-w-[11rem] gap-2 text-base sm:text-sm", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
