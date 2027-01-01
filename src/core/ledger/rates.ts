// What a currency was worth on a day, from the rates saved so far. Pure.

import type { Day, Rates } from './types';

/** The last rate saved on or before the day. For a day before the first one, the first. null when the currency has none. */
export function rateOnFrom(list: Rates[]): (currency: string, day: Day) => number | null {
  const by = new Map<string, { day: Day; rate: number }[]>();
  for (const r of [...list].sort((a, b) => (a.id < b.id ? -1 : 1)))
    for (const [c, rate] of Object.entries(r.rates)) if (rate > 0) by.set(c, [...(by.get(c) ?? []), { day: r.id, rate }]);
  return (currency, day) => {
    const all = by.get(currency);
    if (!all) return null;
    return (all.filter((x) => x.day <= day).at(-1) ?? all[0]).rate;
  };
}
