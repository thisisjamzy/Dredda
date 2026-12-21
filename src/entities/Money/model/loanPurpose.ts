// "What will this pay for?" on an expected loan (design page Debts, A loan
// you expect, frame 251578). The person ticks baskets; Dreda links items, so
// a ticked basket links its open expense and savings items for the loan's
// month (core plannedDebt.ts createPlannedDebt, linkPlannedItems). Those items
// then show the loan as their income until it arrives. Pure; tested in
// test/moneyLoanPurpose.test.ts.

import type { ItemMonth } from '@/src/core/shared/budget/monthBudget';
import { amount as say, shortDay } from './format';

/** The basket Dreda keeps its debts' budget lines in. */
const REPAYMENTS_BASKET = 'debt-repayments';
const r2 = (n: number) => Math.round(n * 100) / 100;

export interface LoanPick {
  bucketId: string;
  itemId: string;
  recurring: boolean;
}

export interface LoanBasket {
  bucketId: string;
  name: string;
  savings: boolean;
  /** Still needed in the loan's month. */
  need: number;
  firstDue: Date | null;
  picks: LoanPick[];
  /** Already paid for by this loan. */
  linked: boolean;
}

/** Baskets with something still to pay or save in the month, soonest first. */
export function loanBaskets(items: ItemMonth[], lineId: string | null): LoanBasket[] {
  const byBasket = new Map<string, LoanBasket>();
  for (const i of items) {
    if (i.archived || i.closed || i.bucketId === REPAYMENTS_BASKET) continue;
    if (i.type !== 'Expense' && i.type !== 'Savings') continue;
    const left = r2(Math.max(0, i.available - Math.max(0, i.actual)));
    const linked = Boolean(lineId) && i.funding.some((f) => f.lineId === lineId);
    if (left <= 0.5 && !linked) continue;
    const b = byBasket.get(i.bucketId) ?? { bucketId: i.bucketId, name: i.bucketName, savings: i.type === 'Savings', need: 0, firstDue: null, picks: [], linked: false };
    const due = [...i.dueDates].sort((a, c) => a.getTime() - c.getTime())[0] ?? null;
    byBasket.set(i.bucketId, {
      ...b,
      need: r2(b.need + left),
      firstDue: due && (!b.firstDue || due < b.firstDue) ? due : b.firstDue,
      picks: [...b.picks, { bucketId: i.bucketId, itemId: i.itemId, recurring: i.recurring }],
      linked: b.linked || linked,
    });
  }
  return [...byBasket.values()].sort((a, b) => (a.firstDue?.getTime() ?? Infinity) - (b.firstDue?.getTime() ?? Infinity) || a.name.localeCompare(b.name));
}

/** The line under a basket: what it needs, or, once ticked, how much of it the
 *  loan covers, sharing the loan out in the order the baskets are listed. */
export function loanCoverLine(baskets: LoanBasket[], ticked: ReadonlySet<string>, loan: number, bucketId: string): string {
  const b = baskets.find((x) => x.bucketId === bucketId);
  if (!b) return '';
  if (!ticked.has(bucketId)) {
    if (b.savings) return `Savings, ${say(b.need)} this month`;
    return b.firstDue ? `${say(b.need)} due on ${shortDay(b.firstDue)}` : `${say(b.need)} this month`;
  }
  let left = loan;
  for (const x of baskets) {
    if (!ticked.has(x.bucketId)) continue;
    if (x.bucketId === bucketId) break;
    left -= x.need;
  }
  const covers = r2(Math.max(0, Math.min(left, b.need)));
  if (loan <= 0.5) return `Needs ${say(b.need)}`;
  if (covers >= b.need - 0.5) return `Covers all ${say(b.need)}`;
  if (covers <= 0.5) return `The loan is used up before this one`;
  return `Covers ${say(covers)} of its ${say(b.need)}`;
}

/** What changes when the ticks are saved on a loan that already exists. */
export function loanPurposeChanges(baskets: LoanBasket[], ticked: ReadonlySet<string>): { add: LoanPick[]; remove: LoanPick[] } {
  return {
    add: baskets.filter((b) => ticked.has(b.bucketId) && !b.linked).flatMap((b) => b.picks),
    remove: baskets.filter((b) => !ticked.has(b.bucketId) && b.linked).flatMap((b) => b.picks),
  };
}
