// What one basket comes to in a month, with the baskets inside it. Each
// kind of money keeps its own figure: spent, saved and owed are never added
// together. Pure.

import { currencyOfItem, inHome, type Book } from './book';
import { lastDay, monthOf } from './days';
import { debtFigures, savedIn } from './figures';
import { lineState, type LineState } from './lineState';
import { round } from './make';
import { duesOf, paymentsOf, inForce, scheduleOf, type Due } from './periods';
import type { Basket, Day, Every, Item, Month } from './types';

interface Sum {
  planned: number;
  done: number;
}

export interface BasketFigures {
  basketId: string;
  /** Spending lines: planned and spent this month. */
  spending: Sum & {
    left: number;
    /** Of what is left, what bills still need. */
    promised: number;
    /** Of what is left, what can be spent bit by bit. */
    free: number;
    /** Of what is left, what is kept in case. */
    ready: number;
    /** What lines went over by. Not hidden by money left on others. */
    over: number;
  };
  income: Sum;
  saving: Sum;
  /** Repayments of what you owe. */
  repaying: Sum;
  /** Money put into investments, and returns. */
  investing: Sum;
  returns: Sum;
  /** What is held in goals now, and what is owed now. */
  held: number;
  owed: number;
  owedToYou: number;
  /** What its spending costs in an average month, with quarterly and yearly lines spread out. */
  monthlyCost: number;
  lines: { item: Item; due: Due; state: LineState }[];
  inside: BasketFigures[];
  /** Lines left out because no exchange rate is known for them. */
  unrated: string[];
}

const A_MONTH: Record<Every, number> = { day: 365 / 12, weekday: 261 / 12, week: 52 / 12, two_weeks: 26 / 12, twice_a_month: 2, month: 1, quarter: 1 / 3, year: 1 / 12 };
const GONE = new Set<Due['state']>(['skipped', 'closed', 'missed', 'before_dredda']);

export function basketFigures(book: Book, basketId: string, month: Month, today: Day): BasketFigures {
  const basket = book.basket.get(basketId)!;
  const out: BasketFigures = {
    basketId,
    spending: { planned: 0, done: 0, left: 0, promised: 0, free: 0, ready: 0, over: 0 },
    income: { planned: 0, done: 0 },
    saving: { planned: 0, done: 0 },
    repaying: { planned: 0, done: 0 },
    investing: { planned: 0, done: 0 },
    returns: { planned: 0, done: 0 },
    held: 0,
    owed: 0,
    owedToYou: 0,
    monthlyCost: 0,
    lines: [],
    inside: [],
    unrated: [],
  };
  const end = lastDay(month);

  for (const item of book.itemsIn.get(basketId) ?? []) {
    const currency = currencyOfItem(book, item);
    const home = (n: number) => {
      const x = n === 0 ? 0 : inHome(book, n, currency, today < end ? today : end);
      if (x == null && !out.unrated.includes(item.id)) out.unrated.push(item.id);
      return x ?? 0;
    };
    const { dues, unmatched } = duesOf(book, item, end);
    const here = dues.filter((d) => (d.period ? d.period.slice(0, 7) : d.due && monthOf(d.due)) === month);
    const extra = unmatched.filter((u) => book.active.find((e) => e.id === u.entryId)?.month === month).reduce((n, u) => n + u.amount, 0);
    const into = sumFor(out, basket, item);

    for (const due of here) {
      const state = lineState(book, item, due, today);
      out.lines.push({ item, due, state });
      if (into) {
        into.done += home(due.paid);
        if (!GONE.has(due.state)) into.planned += home(due.plan);
      }
      if (into === out.spending && !GONE.has(due.state)) {
        const left = home(state.left);
        out.spending.left += left;
        out.spending.over += home(state.over);
        if (state.behaviour === 'bit_by_bit') out.spending.free += left;
        else if (state.behaviour === 'if_needed') out.spending.ready += left;
        else out.spending.promised += left;
      }
    }
    // A one-time line with no day, such as a goal saved for whenever: what moved this month counts in it.
    if (into && dues.some((d) => !d.period && !d.due)) into.done += home(paymentsOf(book, item).reduce((n, p) => n + (p.entry.month === month ? p.amount : 0), 0));
    if (into && extra) {
      into.done += home(extra);
      if (into === out.spending) out.spending.over += home(extra);
    }
    if (into === out.spending) {
      const now = inForce(scheduleOf(item, basket), today < end ? end : today);
      if (now && item.visibility === 'visible' && !(now.until && now.until < `${month}-01`)) out.monthlyCost += home((inForce(item.amounts, end)?.amount ?? 0) * A_MONTH[now.every]);
    }
  }

  const inCurrency = (n: number) => inHome(book, n, basket.currency, today) ?? 0;
  if (basket.type === 'savings') for (const [walletId, n] of savedIn(book, basketId)) out.held += inHome(book, n, book.wallet.get(walletId)?.currency ?? basket.currency, today) ?? 0;
  if (basket.type === 'debt' && !basket.debt?.toYourself) {
    const left = inCurrency(Math.max(0, debtFigures(book, basketId, today).left));
    if (basket.debt?.direction === 'owed') out.owedToYou += left;
    else out.owed += left;
  }

  for (const inner of book.inside.get(basketId) ?? []) {
    // One level only, whatever the records say.
    const f = basketFigures({ ...book, inside: new Map() }, inner.id, month, today);
    out.inside.push(f);
    out.unrated.push(...f.unrated);
    for (const k of ['spending', 'income', 'saving', 'repaying', 'investing', 'returns'] as const) {
      out[k].planned += f[k].planned;
      out[k].done += f[k].done;
    }
    for (const k of ['left', 'promised', 'free', 'ready', 'over'] as const) out.spending[k] += f.spending[k];
    for (const k of ['held', 'owed', 'owedToYou', 'monthlyCost'] as const) out[k] += f[k];
  }
  return tidy(out);
}

/** Which figure a line belongs to. */
function sumFor(f: BasketFigures, basket: Basket, item: Item): Sum | null {
  const inward = item.direction === 'in';
  if (item.direction === 'hold') return f.saving;
  if (basket.type === 'spending' || basket.type === 'savings') return item.direction === 'out' ? f.spending : null;
  if (basket.type === 'income') return f.income;
  if (basket.type === 'investment') return inward ? f.returns : f.investing;
  if (basket.type === 'debt' && basket.debt?.direction !== 'owed' && !inward) return f.repaying;
  return null;
}

function tidy(f: BasketFigures): BasketFigures {
  const r = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? round(v) : v])) as T;
  return r({ ...f, spending: r(f.spending), income: r(f.income), saving: r(f.saving), repaying: r(f.repaying), investing: r(f.investing), returns: r(f.returns) });
}

/** Why a basket cannot go inside another, or null when it can. */
export function insideRefusal(book: Book, innerId: string, outerId: string): string | null {
  const outer = book.basket.get(outerId);
  if (!outer || outer.visibility === 'deleted') return 'That basket no longer exists.';
  if (innerId === outerId) return 'A basket cannot go inside itself.';
  if (outer.insideId) return `"${outer.name}" is already inside another basket.`;
  if (book.inside.get(innerId)?.length) return 'This basket already has baskets inside it.';
  return null;
}

/** Why a basket cannot hold a line, or null when it can. */
export function itemRefusal(basket: Basket, direction: Item['direction']): string | null {
  const fits: Record<Basket['type'], Item['direction'][]> = {
    spending: ['out'],
    income: ['in'],
    savings: ['hold', 'out'],
    debt: basket.debt?.toYourself ? ['in', 'hold'] : ['in', 'out'],
    investment: ['out', 'in'],
    transfer: ['move'],
  };
  return fits[basket.type].includes(direction) ? null : `"${basket.name}" cannot hold this kind of line.`;
}
