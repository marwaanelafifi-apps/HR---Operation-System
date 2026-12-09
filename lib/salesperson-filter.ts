// The salesperson filter used on every sales list (Team Pipeline tabs, Client Requests, Deals,
// Sales Targets). One label for "everyone", one value. Tested in salesperson-filter.test.ts.

export const ALL_SALESPEOPLE = "all";
export const ALL_SALESPEOPLE_LABEL = "All salespeople";

export type FilterOption = { value: string; label: string };

/**
 * Options for the salesperson filter: any `leading` options (for example "My requests"), then
 * "All salespeople", then each person once, in the given order. People without an id, and
 * people whose id is already a leading option, are skipped.
 */
export function salespersonOptions(
  people: ReadonlyArray<{ id: string; name: string }>,
  leading: ReadonlyArray<FilterOption> = [],
): FilterOption[] {
  const seen = new Set<string>([...leading.map(o => o.value), ALL_SALESPEOPLE]);
  const out: FilterOption[] = [...leading, { value: ALL_SALESPEOPLE, label: ALL_SALESPEOPLE_LABEL }];
  for (const p of people) {
    if (!p.id || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push({ value: p.id, label: p.name });
  }
  return out;
}
