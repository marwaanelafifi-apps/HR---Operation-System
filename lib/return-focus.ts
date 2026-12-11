/**
 * Where focus goes when a dialog closes: the first element in the opener chain that can still
 * take focus (the opener, then the opener of the dialog it sat in, …). `undefined` leaves the
 * choice to Radix. Pure so it can be tested without a DOM (lib/return-focus.test.ts).
 */
export function pickReturnTarget<T>(chain: readonly T[], usable: (el: T) => boolean): T | undefined {
  return chain.find(usable);
}
