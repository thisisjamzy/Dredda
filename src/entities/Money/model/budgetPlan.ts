// Planning a month (design page Budget, sections 2 and 4): a first split of
// what is not planned yet, ways to make a month that goes over fit, the
// one-time basket, and the income plan. Pure; tested in
// test/moneyBudgetPlan.test.ts.

import { addMonths, type ItemMonth, type MonthBudget } from '@/src/core/shared/budget/monthBudget';
import type { MonthTotals } from '@/src/core/shared/budget/monthTotals';
import { fundingView } from '@/src/core/shared/budget/funding';
import type { AllocationEndpoint } from '@/src/core/shared/firestore/types';
import { amount, shortDay } from './format';
import { monthWord, type BasketPlan } from './baskets';
import type { BudgetBasketInfo, ItemDates } from './budget';
import { fundedByItem, spread, type BudgetMove } from './budgetMoves';
import { spendableOf, type HomeWallet } from './home';

const r2 = (n: number) => Math.round(n * 100) / 100;

// ---- Plan what is left ----

export interface PlanPlace {
  basketId: string;
  name: string;
  flow: 'expense' | 'savings';
  note: string;
  /** What it still needs; null when it has no set amount. */
  need: number | null;
  /** Where money given to it is recorded. */
  places: { place: AllocationEndpoint; room: number }[];
}

const groupsOf = (b: MonthBudget) => b.buckets.filter((g) => !g.archived && !g.closed && g.items.some((i) => i.type === 'Expense' || i.type === 'Savings'));
const endpoint = (i: ItemMonth): AllocationEndpoint => ({ kind: 'item', bucketId: i.bucketId, itemId: i.itemId, month: i.month });

/** Where money that is not planned yet can go: first what still needs it
 *  (a one-time basket due next month, a savings target), then the rest. */
export function planPlaces(input: { budget: MonthBudget; next: MonthBudget; nextMoves: BudgetMove[]; baskets: BudgetBasketInfo[]; plans: Pick<BasketPlan, 'id' | 'target' | 'paidEver'>[] }): { suggested: PlanPlace[]; others: PlanPlace[] } {
  const { budget, next } = input;
  const info = new Map(input.baskets.map((b) => [b.id, b]));
  const plan = new Map(input.plans.map((p) => [p.id, p]));
  const suggested: PlanPlace[] = [];
  const others: PlanPlace[] = [];
  const funded = fundedByItem(input.nextMoves, next.month);

  for (const g of groupsOf(next)) {
    if (info.get(g.bucketId)?.regular !== false) continue;
    const items = [...g.items].sort((a, c) => (a.due?.getTime() ?? 0) - (c.due?.getTime() ?? 0));
    const places = items.map((i) => ({ place: endpoint(i), room: Math.max(0, i.planned - i.actual - (funded.get(i.itemId) ?? 0)) }));
    const need = r2(places.reduce((s, p) => s + p.room, 0));
    if (need > 0.5) suggested.push({ basketId: g.bucketId, name: g.name, flow: 'expense', note: `Needs ${amount(need)} in ${monthWord(next.month)}`, need, places });
  }
  for (const g of groupsOf(budget)) {
    // An item already paid or saved for the month can still be given more
    // (James, 27 December 2026): a savings basket whose month is done, or a
    // debt repayment already paid, stays in the list.
    const kinds = g.items.filter((i) => i.type === 'Expense' || i.type === 'Savings');
    const stillOpen = kinds.filter((i) => !i.closed);
    const open = stillOpen.length ? stillOpen : kinds;
    if (!open.length) continue;
    const saving = open[0].type === 'Savings';
    const p = plan.get(g.bucketId);
    const toGo = saving && p?.target ? r2(Math.max(0, p.target - p.paidEver)) : null;
    const places = [{ place: endpoint(open[open.length - 1]), room: 0 }];
    if (toGo !== null && toGo > 0.5) suggested.push({ basketId: g.bucketId, name: g.name, flow: 'savings', note: `${amount(toGo)} to go`, need: toGo, places });
    else others.push({ basketId: g.bucketId, name: g.name, flow: saving ? 'savings' : 'expense', note: `${amount(g.available)} planned in ${monthWord(budget.month)}`, need: null, places });
  }
  // Savings first among the rest, so pushing money to savings is one tap away.
  others.sort((a, c) => Number(c.flow === 'savings') - Number(a.flow === 'savings'));
  return { suggested: suggested.filter((s, n) => suggested.findIndex((x) => x.basketId === s.basketId) === n), others };
}

/** A first split: most to the nearest need, in round thousands, the rest to the next. */
export function firstSplit(total: number, places: Pick<PlanPlace, 'need'>[]): number[] {
  const out: number[] = [];
  let rest = r2(total);
  places.forEach((p, n) => {
    const need = p.need ?? 0;
    const last = n === places.length - 1;
    const share = last ? rest : Math.min(rest, Math.round((rest * 0.7) / 5000) * 5000 || rest);
    const take = r2(Math.min(share, need));
    out.push(take);
    rest = r2(rest - take);
  });
  return out;
}

/** The moves a typed split records: from what is not planned, to each basket's items. */
export function planMoves(month: string, given: { place: PlanPlace; amount: number }[]): { from: AllocationEndpoint; to: AllocationEndpoint; month: string; amount: number }[] {
  return given.flatMap(({ place, amount: n }) => spread(n, place.places).map((p) => ({ from: { kind: 'pool' as const }, to: p.place, month, amount: p.amount })));
}

// ---- Ways to make it fit ----

export type FitWay =
  | { kind: 'wallet'; key: string; title: string; note: string; action: string; amount: number; walletId: string; places: { place: AllocationEndpoint; room: number }[] }
  | { kind: 'later'; key: string; title: string; note: string; action: string; amount: number; bucketId: string; itemId: string; itemName: string; month: string }
  | { kind: 'pause'; key: string; title: string; note: string; action: string; amount: number; bucketId: string; itemIds: string[]; basketName: string };

/** What a wallet should have to spare at the end of this month: what it
 *  holds, less what is still due from it, plus the income still to come. */
export function spareAtEnd(wallet: HomeWallet, budget: MonthBudget): number {
  let spare = spendableOf(wallet);
  for (const i of budget.items) {
    if (i.closed || i.archived) continue;
    const left = Math.max(0, i.available - i.actual);
    if (i.type === 'Income') {
      if ((i.toAccountId ?? i.accountId) === wallet.id) spare += left;
    } else {
      if (i.accountId === wallet.id) spare -= left;
      if (i.type === 'Transfer' && i.toAccountId === wallet.id) spare += left;
    }
  }
  return r2(spare);
}

/** For a month ahead that plans more than it expects. `current` is the month running now. */
export function fitWays(input: { budget: MonthBudget; totals: MonthTotals; baskets: BudgetBasketInfo[]; wallets: HomeWallet[]; current: MonthBudget; moves: BudgetMove[] }): FitWay[] {
  const { budget, totals, wallets, current, moves } = input;
  const over = r2(-totals.leftToPlan);
  if (over <= 0.5) return [];
  const out: FitWay[] = [];
  const word = monthWord(budget.month);
  const info = new Map(input.baskets.map((b) => [b.id, b]));
  const funded = fundedByItem(moves, budget.month);
  const spending = budget.items.filter((i) => i.type === 'Expense' && !i.archived && !i.closed);

  // Money a wallet will still have, less what was already promised from it.
  const promised = (id: string) => moves.filter((m) => m.from.kind === 'savings' && m.from.accountId === id && !m.transferId).reduce((s, m) => s + m.amount, 0);
  const best = wallets
    .filter((w) => w.type !== 'Savings Account')
    .map((w) => ({ w, spare: r2(spareAtEnd(w, current) - promised(w.id)) }))
    .sort((a, c) => c.spare - a.spare)[0];
  if (best && best.spare > 0.5) {
    const take = Math.min(over, best.spare);
    const places = [...spending]
      .sort((a, c) => Number(info.get(a.bucketId)?.regular !== false) - Number(info.get(c.bucketId)?.regular !== false) || (a.due?.getTime() ?? 0) - (c.due?.getTime() ?? 0))
      .map((i) => ({ place: endpoint(i), room: Math.max(0, i.planned - (funded.get(i.itemId) ?? 0)) }));
    out.push({ kind: 'wallet', key: 'wallet', title: `Take ${amount(take)} from ${best.w.name}`, note: `It should have ${amount(best.spare)} to spare at the end of ${monthWord(current.month)}`, action: 'Use it', amount: take, walletId: best.w.id, places });
  }

  // The latest one-time payment that is worth moving a month.
  const later = spending
    .filter((i) => i.actual < 0.5 && info.get(i.bucketId)?.regular === false && !funded.has(i.itemId))
    .sort((a, c) => (c.due?.getTime() ?? 0) - (a.due?.getTime() ?? 0) || c.planned - a.planned)[0];
  const nextMonth = addMonths(budget.month, 1);
  if (later)
    out.push({ kind: 'later', key: 'later', title: `Pay for ${later.name} in ${monthWord(nextMonth)}`, note: `${amount(later.planned)} less in ${word}`, action: 'Move it', amount: later.planned, bucketId: later.bucketId, itemId: later.itemId, itemName: later.name, month: nextMonth });

  // The biggest savings basket can wait a month.
  const pause = budget.buckets
    .filter((g) => !g.archived && !g.closed && g.actual < 0.5 && g.planned > 0.5 && g.items.every((i) => i.type === 'Savings'))
    .sort((a, c) => c.planned - a.planned)[0];
  if (pause)
    out.push({ kind: 'pause', key: 'pause', title: `Pause ${pause.name} for ${word}`, note: `${amount(pause.planned)} less in ${word}`, action: 'Pause', amount: pause.planned, bucketId: pause.bucketId, itemIds: pause.items.map((i) => i.itemId), basketName: pause.name });
  return out;
}

// ---- The one-time basket ----

/** The basket one-time expenses go into: a spending basket called One-time. */
export function oneTimeBasket<T extends { id: string; name: string; type?: string; archived?: boolean }>(buckets: T[]): T | null {
  return buckets.find((b) => !b.archived && (b.type ?? 'Expense') === 'Expense' && /^one[\s-]?time$/i.test(b.name.trim())) ?? null;
}

// ---- The income plan ----

export interface IncomePlanRow {
  id: string;
  name: string;
  /** "Everyday, Mon 28 Dec", "MTN Mobile Money, 4 times". */
  detail: string;
  expected: number;
  received: number;
  /** Planned in baskets and linked to this income. */
  given: number;
  free: number;
  /** "Monthly bills, School". */
  paysFor: string;
}

export interface IncomePlanView {
  expected: number;
  received: number;
  toCome: number;
  given: number;
  notPlanned: number;
  rows: IncomePlanRow[];
  /** Planned in baskets that say no income. */
  noIncome: number;
  noIncomeBaskets: string[];
}

export function incomePlan(budget: MonthBudget, totals: MonthTotals, dates: ItemDates, walletName: (id: string | null) => string): IncomePlanView {
  const f = fundingView(budget);
  const byId = new Map(budget.items.map((i) => [i.itemId, i]));
  const rows = f.rows
    .filter((r) => r.expected > 0.5 || r.received > 0.5)
    .map((r): IncomePlanRow => {
      const i = byId.get(r.lineId);
      const days = i?.dueDates.length ? i.dueDates : (dates.get(r.lineId) ?? (r.due ? [r.due] : []));
      const when = days.length > 1 ? `${days.length} times` : days.length ? shortDay(days[0]) : '';
      const names = [...new Map([...r.uses].sort((a, c) => c.amount - a.amount).map((u) => [u.bucketId, u.bucketName])).values()];
      return {
        id: r.lineId,
        name: r.name,
        detail: [walletName(i?.toAccountId ?? r.accountId), when].filter(Boolean).join(', '),
        expected: r.expected,
        received: r.received,
        given: r.assigned,
        free: r.free,
        paysFor: names.join(', '),
      };
    })
    .sort((a, c) => c.expected - a.expected);
  return {
    expected: totals.income.expected,
    received: totals.income.received,
    toCome: totals.income.notYetReceived,
    given: r2(totals.expenses.planned + totals.savings.planned),
    notPlanned: totals.leftToPlan,
    rows,
    noIncome: f.unfunded,
    noIncomeBaskets: f.unfundedBuckets.map((b) => b.bucketName),
  };
}
