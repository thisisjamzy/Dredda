// Moving basket items' dates (James, 27 December 2026): one item or many,
// for one month or from a month on. A month can carry its own date (moved on
// Payments, or saved with a month's own amount, or a "from this month" day),
// and that wins over the item's usual date, which is why editing the usual
// date alone left some months where they were. Moving from a month on resets
// those months' own dates too. Amounts are never touched.

import { itemOccurrenceDetail, type BudgetItemLike } from '@/src/core/shared/budget/monthBudget';
import type { CadenceBasket } from '@/src/core/shared/budget/cadence';
import type { PlanPatch } from '@/src/core/shared/budget/planPatch';

export type MoveScope = 'month' | 'future';

type Dated = BudgetItemLike & {
  scheduleOverrides?: Record<string, unknown>;
  monthOverrides?: Record<string, { amount: number; dueDate?: unknown }>;
  changesFrom?: Record<string, { dueDay?: number }>;
};

const dayIn = (month: string, day: number) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, Math.min(Math.max(1, day), new Date(y, m, 0).getDate()));
};

/** Can it move to one day? Only an item with one date in the month (not weekly). */
export function movable(item: BudgetItemLike, month: string, basket: CadenceBasket | null): boolean {
  const d = itemOccurrenceDetail(item, month, basket);
  return Boolean(d && (d.dates.length ? d.dates.length : 1) === 1);
}

/** What to write so the item falls on `day` (of the month) in `month`, or from `month` on. */
export function datesPatch(item: BudgetItemLike, month: string, day: number, scope: MoveScope, basket: CadenceBasket | null): PlanPatch {
  const it = item as Dated;
  const date = dayIn(month, day);
  const recurring = Boolean(itemOccurrenceDetail(item, month, basket)?.recurring);
  const set: Record<string, unknown> = {};
  const clear: string[] = [];
  if (!recurring) {
    // A one-off just takes the new date.
    set.dueDate = date;
    if (it.scheduleOverrides?.[month]) clear.push(`scheduleOverrides.${month}`);
    return { month, set, clear, unskip: false };
  }
  if (scope === 'month') {
    set[`scheduleOverrides.${month}`] = date;
    return { month, set, clear, unskip: false };
  }
  set[`changesFrom.${month}.dueDay`] = day;
  for (const k of Object.keys(it.scheduleOverrides ?? {})) if (k >= month) clear.push(`scheduleOverrides.${k}`);
  for (const [k, o] of Object.entries(it.monthOverrides ?? {})) if (k >= month && o?.dueDate) set[`monthOverrides.${k}.dueDate`] = dayIn(k, day);
  for (const [k, c] of Object.entries(it.changesFrom ?? {})) if (k > month && c?.dueDay !== undefined) clear.push(`changesFrom.${k}.dueDay`);
  return { month, set, clear, unskip: false };
}
