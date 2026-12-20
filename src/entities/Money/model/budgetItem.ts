// One basket item in one month (design page Budget, section 5): over plan,
// covered or explained, money left, or due. Everything here is read from
// Dreda's month budget; nothing is worked out twice. Pure; tested in
// test/moneyBudgetPlan.test.ts.

import { addMonths, type ItemMonth, type MonthBudget } from '@/src/core/shared/budget/monthBudget';
import type { AllocationEndpoint } from '@/src/core/shared/firestore/types';
import { amount, shortDay } from './format';
import { monthWord } from './baskets';
import { monthWhen, occurrences, type BudgetBasketInfo, type ItemDates } from './budget';
import { isFunding, type BudgetMove, type OverspendNote } from './budgetMoves';

const r2 = (n: number) => Math.round(n * 100) / 100;

export type ItemState = 'over' | 'left' | 'due' | 'done' | 'closed';

export interface ItemMove {
  id: string;
  /** "4 000 from Transport". */
  title: string;
  detail: string;
}

export interface BudgetItemView {
  state: ItemState;
  /** The card's label: "Over plan", "Over, explained", "Covered", "Money left", "Due Fri 18 Dec". */
  label: string;
  figure: number;
  planned: number;
  actual: number;
  /** How far past its plan it went, before anything covered it. */
  over: number;
  /** Still to be covered from somewhere. */
  toCover: number;
  /** What can be moved on. */
  left: number;
  /** "Over, explained", "Covered". */
  chip: string | null;
  note: OverspendNote | null;
  noteText: string | null;
  moves: ItemMove[];
  /** The rest of the basket makes up for it, so nothing has to be covered. */
  basketHasRoom: boolean;
}

/** "Noticed later. It could not have been avoided. Prices went up." */
export function noteLine(n: OverspendNote): string {
  const avoid = { avoidable: 'It could have been avoided.', partly: 'You were not sure it could be avoided.', unavoidable: 'It could not have been avoided.' }[n.avoidability];
  const said = n.note.trim();
  return [n.later ? 'Noticed later.' : 'A choice at the time.', avoid, said && (/[.!?]$/.test(said) ? said : `${said}.`)].filter(Boolean).join(' ');
}

export function budgetItemView(input: { item: ItemMonth; budget: MonthBudget; moves: BudgetMove[]; notes: OverspendNote[]; now: Date; dates: ItemDates; walletName: (id: string | null) => string }): BudgetItemView {
  const { item: i, budget, now } = input;
  const mine = input.moves.filter((m) => !isFunding(m, i.month) && [m.from, m.to].some((e) => e.kind === 'item' && e.itemId === i.itemId && e.month === i.month));
  const covered = r2(mine.filter((m) => m.reason === 'cover_overspend' && m.to.kind === 'item' && m.to.itemId === i.itemId).reduce((s, m) => s + m.amount, 0));
  const planned = r2(i.available - covered);
  const spending = i.type === 'Expense';
  const over = spending ? r2(Math.max(0, i.actual - planned)) : 0;
  const note = input.notes.find((n) => n.itemIds.includes(i.itemId)) ?? null;
  const toCover = r2(i.unfunded);
  const left = r2(Math.max(0, i.remaining));
  const when = monthWhen(i.month, now);
  const next = occurrences(i, input.dates).find((o) => !o.paid) ?? null;

  const nameOf = (e: AllocationEndpoint) => (e.kind === 'pool' ? 'Not planned yet' : e.kind === 'savings' ? input.walletName(e.accountId) : (budget.buckets.find((g) => g.bucketId === e.bucketId)?.name ?? 'another basket'));
  const itemName = (e: AllocationEndpoint) => (e.kind === 'item' ? (budget.items.find((x) => x.itemId === e.itemId)?.name ?? '') : '');
  const moves = mine.map((m): ItemMove => {
    const incoming = m.to.kind === 'item' && m.to.itemId === i.itemId && m.to.month === i.month;
    const other = incoming ? m.from : m.to;
    const otherMonth = other.kind === 'item' && other.month !== i.month ? monthWord(other.month) : null;
    return {
      id: m.id,
      title: `${amount(m.amount)} ${incoming ? 'from' : 'to'} ${otherMonth ?? nameOf(other)}`,
      detail: [otherMonth ? '' : itemName(other), m.at ? shortDay(m.at) : ''].filter(Boolean).join(', '),
    };
  });

  let state: ItemState = 'done';
  let label = i.type === 'Savings' ? 'Saved' : i.type === 'Income' ? 'Received' : i.type === 'Transfer' ? 'Moved' : 'Paid';
  let figure = i.actual;
  let chip: string | null = null;
  if (over > 0.5) {
    state = 'over';
    figure = over;
    const done = toCover <= 0.5 && covered > 0.5;
    label = note ? 'Over, explained' : done ? 'Over, covered' : 'Over plan';
    chip = note || done ? label : null;
  } else if (i.closed) {
    state = 'closed';
    label = left > 0.5 ? 'Closed, money left' : 'Closed';
    figure = left > 0.5 ? left : i.actual;
  } else if (left > 0.5 && next && (when !== 'past' || next.date >= now) && i.actual < 0.5) {
    state = 'due';
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    label = i.type === 'Income' ? `Expected ${shortDay(next.date)}` : `${next.date < dayStart ? 'Was due' : 'Due'} ${shortDay(next.date)}`;
    figure = left;
  } else if (left > 0.5) {
    state = 'left';
    label = i.type === 'Income' ? 'Still to come' : 'Money left';
    figure = left;
  }
  return { state, label, figure, planned, actual: i.actual, over, toCover, left, chip, note, noteText: note ? noteLine(note) : null, moves, basketHasRoom: over > 0.5 && toCover <= 0.5 && covered <= 0.5 };
}

// ---- Cover it from other baskets ----

export interface CoverSource {
  key: string;
  name: string;
  note: string;
  room: number;
  places: { place: AllocationEndpoint; room: number }[];
}

/** The baskets with money left in the month, the one with most first, then what is not planned. */
export function coverSources(budget: MonthBudget, notPlanned: number, bucketId: string): CoverSource[] {
  const word = monthWord(budget.month);
  const out = budget.buckets
    .filter((g) => g.bucketId !== bucketId && !g.archived && g.remaining > 0.5 && g.items.some((i) => i.type === 'Expense' || i.type === 'Savings'))
    .map((g): CoverSource => {
      const places = g.items
        .filter((i) => (i.type === 'Expense' || i.type === 'Savings') && i.remaining > 0.5)
        .sort((a, c) => c.remaining - a.remaining)
        .map((i) => ({ place: { kind: 'item' as const, bucketId: i.bucketId, itemId: i.itemId, month: i.month }, room: i.remaining }));
      return { key: g.bucketId, name: g.name, note: `${amount(g.remaining)} left in ${word}`, room: g.remaining, places };
    })
    .sort((a, c) => c.room - a.room);
  if (notPlanned > 0.5) out.push({ key: 'pool', name: 'Not planned yet', note: `${amount(notPlanned)} not given a job`, room: r2(notPlanned), places: [{ place: { kind: 'pool' }, room: r2(notPlanned) }] });
  return out;
}

// ---- Move what is left ----

export interface LeftTargets {
  baskets: { id: string; name: string; place: AllocationEndpoint }[];
  savings: { id: string; name: string; walletName: string; place: AllocationEndpoint }[];
  /** The same item next month; null when it does not come back. */
  nextMonth: { month: string; place: AllocationEndpoint } | null;
}

export function leftTargets(item: ItemMonth, budget: MonthBudget, baskets: BudgetBasketInfo[], walletName: (id: string | null) => string): LeftTargets {
  const places = (type: 'Expense' | 'Savings') =>
    budget.buckets
      .filter((g) => g.bucketId !== item.bucketId && !g.archived && !g.closed)
      .flatMap((g) => {
        const open = g.items.filter((i) => i.type === type && !i.closed);
        const to = open[open.length - 1];
        return to ? [{ id: g.bucketId, name: g.name, walletName: walletName(to.toAccountId), place: { kind: 'item' as const, bucketId: g.bucketId, itemId: to.itemId, month: to.month } }] : [];
      });
  const regular = baskets.find((b) => b.id === item.bucketId)?.regular !== false && item.recurring;
  const next = addMonths(item.month, 1);
  return {
    baskets: places('Expense'),
    savings: places('Savings'),
    nextMonth: regular ? { month: next, place: { kind: 'item', bucketId: item.bucketId, itemId: item.itemId, month: next } } : null,
  };
}
