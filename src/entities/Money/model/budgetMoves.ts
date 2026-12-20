// Budget moves: money given from one part of a month's plan to another
// (Dreda's allocations), and what they do to the month's totals. Dreda's
// engine adds a move to the item it goes to; this works out the rest, so
// "Not planned yet" goes down once money is given a job. Pure; tested in
// test/moneyBudgetPlan.test.ts.

import type { ItemMonth, MonthBudget } from '@/src/core/shared/budget/monthBudget';
import type { MonthTotals } from '@/src/core/shared/budget/monthTotals';
import type { AllocationEndpoint, AllocationReason } from '@/src/core/shared/firestore/types';

/** One recorded move, in the display currency. Undone ones are left out. */
export interface BudgetMove {
  id: string;
  month: string;
  from: AllocationEndpoint;
  to: AllocationEndpoint;
  amount: number;
  reason: AllocationReason;
  /** Set when the move also made a real transfer. */
  transferId: string | null;
  at: Date | null;
}

/** A settled explanation of an overspend (Dreda's overspendJustifications). */
export interface OverspendNote {
  id: string;
  itemIds: string[];
  later: boolean;
  avoidability: 'avoidable' | 'partly' | 'unavoidable';
  note: string;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Money found outside this month's income that pays for what it already
 * plans: kept back in an earlier month ("Plan it"), or promised from what a
 * wallet already holds ("Ways to make it fit"). It does not make the item
 * bigger, so it is taken off what the engine added.
 */
export function isFunding(m: BudgetMove, month: string): boolean {
  if (m.to.kind !== 'item' || m.to.month !== month) return false;
  return (m.from.kind === 'pool' && m.month < month) || (m.from.kind === 'savings' && !m.transferId);
}

/** Funding by item id. */
export function fundedByItem(moves: BudgetMove[], month: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of moves) if (isFunding(m, month) && m.to.kind === 'item') out.set(m.to.itemId, r2((out.get(m.to.itemId) ?? 0) + m.amount));
  return out;
}

/**
 * The month as Dredda shows it, with funding taken back off the items it
 * pays for: an item still plans what it planned. A basket that went over is
 * worked out again without it.
 */
function withoutFunding(budget: MonthBudget, funded: Map<string, number>): MonthBudget {
  if (!funded.size) return budget;
  const items = budget.items.map((i) => {
    const f = funded.get(i.itemId) ?? 0;
    if (!f) return i;
    const available = r2(i.available - f);
    return { ...i, available, remaining: r2(available - i.actual) };
  });
  const byBucket = new Map<string, ItemMonth[]>();
  for (const i of items) byBucket.set(i.bucketId, [...(byBucket.get(i.bucketId) ?? []), i]);
  const fundedBuckets = new Set(items.filter((i) => funded.has(i.itemId)).map((i) => i.bucketId));
  for (const id of fundedBuckets) {
    const list = (byBucket.get(id) ?? []).filter((i) => i.type !== 'Income' && !i.archived);
    const net = r2(-list.reduce((s, i) => s + i.remaining, 0));
    const over = list.filter((i) => i.remaining < 0);
    const total = over.reduce((s, i) => s - i.remaining, 0);
    for (const i of list) i.unfunded = net > 0 && i.remaining < 0 ? r2((-i.remaining / total) * net) : 0;
  }
  const buckets = budget.buckets.map((g) => {
    if (!fundedBuckets.has(g.bucketId)) return g;
    const list = byBucket.get(g.bucketId) ?? [];
    const available = r2(g.available - list.reduce((s, i) => s + (funded.get(i.itemId) ?? 0), 0));
    return { ...g, items: list, available, remaining: r2(available - g.actual) };
  });
  return { ...budget, items, buckets, itemsByKey: new Map(items.map((i) => [i.key, i])) };
}

/** Money this month keeps back for a later one. */
export function keptForLater(moves: BudgetMove[], month: string): number {
  return r2(
    moves
      .filter((m) => m.to.kind === 'item' && m.to.month > month && (m.from.kind === 'item' ? m.from.month === month : m.from.kind === 'pool' && m.month === month))
      .reduce((s, m) => s + m.amount, 0),
  );
}

/** The month and its totals with its moves counted: what is planned, and what is still not planned. */
export function withMoves(raw: MonthBudget, totals: MonthTotals, moves: BudgetMove[]): { budget: MonthBudget; totals: MonthTotals } {
  if (!moves.length) return { budget: raw, totals };
  const month = raw.month;
  const funded = fundedByItem(moves, month);
  const budget = withoutFunding(raw, funded);
  const live = budget.items.filter((i) => !i.archived || i.actual !== 0);
  const net = (type: ItemMonth['type']) => live.filter((i) => i.type === type).reduce((s, i) => s + i.available - i.planned, 0);
  let pool = 0;
  for (const m of moves) {
    if (m.month !== month) continue;
    if (m.from.kind === 'pool') pool -= m.amount;
    if (m.to.kind === 'pool') pool += m.amount;
  }
  const found = [...funded.values()].reduce((s, n) => s + n, 0);
  const planned = r2(totals.expenses.planned + net('Expense'));
  const savings = r2(totals.savings.planned + net('Savings'));
  return {
    budget,
    totals: {
      ...totals,
      expenses: { ...totals.expenses, planned, left: r2(planned - totals.expenses.spent) },
      savings: { ...totals.savings, planned: savings, left: r2(Math.max(0, savings - totals.savings.saved)) },
      leftToPlan: r2(totals.leftToPlan + pool + found),
    },
  };
}

/** Splits an amount over places in order, each up to its room; the last one takes any rest. */
export function spread<T>(amount: number, places: { place: T; room: number }[]): { place: T; amount: number }[] {
  const out: { place: T; amount: number }[] = [];
  let rest = r2(amount);
  places.forEach((p, n) => {
    if (rest <= 0.004) return;
    const take = n === places.length - 1 ? rest : r2(Math.min(rest, Math.max(0, p.room)));
    if (take <= 0.004) return;
    out.push({ place: p.place, amount: take });
    rest = r2(rest - take);
  });
  return out;
}

/** The same, but never past the room there is (taking money from baskets). */
export function takeFrom<T>(amount: number, places: { place: T; room: number }[]): { place: T; amount: number }[] {
  let rest = r2(amount);
  const out: { place: T; amount: number }[] = [];
  for (const p of places) {
    const take = r2(Math.min(rest, Math.max(0, p.room)));
    if (take <= 0.004) continue;
    out.push({ place: p.place, amount: take });
    rest = r2(rest - take);
  }
  return out;
}
