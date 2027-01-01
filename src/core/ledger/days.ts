// Days and months as text ('2026-12-24', '2026-12'), so a day never shifts
// with the time zone of the phone. Pure.

import type { Day, Month } from './types';

const DAY = 86_400_000;
const utc = (d: Day) => Date.parse(`${d}T00:00:00Z`);
const two = (n: number) => String(n).padStart(2, '0');

export const addDays = (d: Day, n: number): Day => new Date(utc(d) + n * DAY).toISOString().slice(0, 10);
/** Days from a to b. */
export const daysBetween = (a: Day, b: Day): number => Math.round((utc(b) - utc(a)) / DAY);
/** 1 is Monday, 7 is Sunday. */
export const weekdayOf = (d: Day): number => new Date(utc(d)).getUTCDay() || 7;
export const monthOf = (d: Day): Month => d.slice(0, 7);
export const dayOfMonth = (d: Day): number => Number(d.slice(8, 10));

export function addMonths(m: Month, n: number): Month {
  const at = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + n;
  return `${String(Math.floor(at / 12)).padStart(4, '0')}-${two((at % 12) + 1)}`;
}
export const monthsBetween = (a: Month, b: Month): number => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
export const lastDay = (m: Month): Day => addDays(`${addMonths(m, 1)}-01`, -1);
/** Day 31 of a shorter month is its last day. */
export const dayIn = (m: Month, day: number): Day => {
  const last = lastDay(m);
  return day >= dayOfMonth(last) ? last : `${m}-${two(Math.max(1, day))}`;
};
/** The engines ported from Dreda take local dates. */
export const localDate = (d: Day): Date => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, dayOfMonth(d));

/** The day a date falls on here. */
export const dayFromDate = (d: Date): Day => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
