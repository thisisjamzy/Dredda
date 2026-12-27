import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemOccurrenceDetail } from '../src/core/shared/budget/monthBudget';
import { datesPatch, movable } from '../src/entities/Money/model/moveDates';
import { SAMPLE_BASKETS, SAMPLE_BASKET_ITEMS } from '../src/entities/Money/api/sampleBaskets';

const ts = (d: Date) => ({ toDate: () => d }) as never;
const bills = SAMPLE_BASKETS.find((b) => b.id === 'bills')!;
const rent = SAMPLE_BASKET_ITEMS.bills.find((i) => i.name === 'Rent')!;

/** The patch applied the way Firestore would, dates as stored. */
function apply<T extends object>(item: T, p: ReturnType<typeof datesPatch>): T {
  const copy = (v: unknown): unknown => (v && typeof v === 'object' && !Array.isArray(v) && !('toDate' in v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v);
  const out = copy(item) as Record<string, unknown>;
  const walk = (path: string, fn: (parent: Record<string, unknown>, key: string) => void) => {
    const keys = path.split('.');
    let at = out;
    for (const k of keys.slice(0, -1)) at = (at[k] ??= {}) as Record<string, unknown>;
    fn(at, keys.at(-1)!);
  };
  for (const [path, v] of Object.entries(p.set)) walk(path, (o, k) => (o[k] = v instanceof Date ? ts(v) : v));
  for (const path of p.clear) walk(path, (o, k) => delete o[k]);
  return out as T;
}
const dayOf = (item: Parameters<typeof itemOccurrenceDetail>[0], month: string) => {
  const d = itemOccurrenceDetail(item, month, bills);
  return (d?.dates[0] ?? d?.due)?.getDate();
};

test('moving from a month on wins over months with a date of their own', () => {
  const stuck = { ...rent, scheduleOverrides: { '2027-02': ts(new Date(2027, 1, 20)) }, monthOverrides: { '2027-03': { amount: 70000, dueDate: ts(new Date(2027, 2, 25)) } } };
  assert.equal(dayOf(stuck, '2027-02'), 20);
  const moved = apply(stuck, datesPatch(stuck, '2027-01', 3, 'future', bills));
  for (const m of ['2027-01', '2027-02', '2027-03', '2027-06']) assert.equal(dayOf(moved, m), 3, m);
  // The month's own amount stays.
  assert.equal(itemOccurrenceDetail(moved, '2027-03', bills)?.planned, 70000);
});

test('moving one month leaves the others alone', () => {
  const moved = apply(rent, datesPatch(rent, '2027-01', 10, 'month', bills));
  assert.equal(dayOf(moved, '2027-01'), 10);
  assert.equal(dayOf(moved, '2027-02'), dayOf(rent, '2027-02'));
});

test('weekly items keep their own days', () => {
  assert.equal(movable(rent, '2027-01', bills), true);
});
