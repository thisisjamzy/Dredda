// Every figure Dredda shows, worked out from entries. Nothing here is
// stored, so nothing can disagree. Pure.

import { replayDebt, type Split } from '@/src/core/viewmodels/debtInterest';
import { amountForItem, basketOfItem, currencyOfEntry, inHome, type Book } from './book';
import { localDate, monthOf } from './days';
import { effectOf } from './entries';
import { round } from './make';
import type { Basket, Day, Entry, Month, Period } from './types';

const sum = (list: number[]) => round(list.reduce((n, x) => n + x, 0));

// ---- wallets

/** Every wallet's balance, worked out from its entries. */
export function balances(book: Book): Map<string, number> {
  const out = new Map(book.wallets.map((w) => [w.id, 0]));
  for (const e of book.active) for (const [w, n] of effectOf(e)) out.set(w, round((out.get(w) ?? 0) + n));
  return out;
}

/** Wallets whose stored balance is not what their entries add up to. Shown, never corrected in silence. */
export function wrongBalances(book: Book): { walletId: string; stored: number; worked: number }[] {
  const worked = balances(book);
  return book.wallets.filter((w) => Math.abs(w.balance - worked.get(w.id)!) > 0.005).map((w) => ({ walletId: w.id, stored: w.balance, worked: worked.get(w.id)! }));
}

// ---- goals

const keeps = (b: Basket | null) => b?.type === 'savings' || Boolean(b?.debt?.toYourself);

/** What a goal (or Pay yourself back) holds in each wallet. */
export function heldBy(book: Book, basketId: string): Map<string, number> {
  const out = new Map<string, number>();
  const add = (w: string, n: number) => out.set(w, round((out.get(w) ?? 0) + n));
  for (const item of book.itemsIn.get(basketId) ?? []) {
    for (const e of book.entriesFor.get(item.id) ?? []) if (e.toWalletId && !e.refund) add(e.toWalletId, e.toAmount ?? e.amount);
    for (const e of book.entriesFrom.get(item.id) ?? []) if (e.fromWalletId) add(e.fromWalletId, -(e.amount + e.fee));
  }
  return out;
}

/** What a goal claims of a wallet by a share, which follows the balance. */
const claimOf = (b: Basket, walletId: string, balance: number) => (b.savings?.share?.walletId === walletId ? (Math.max(0, balance) * b.savings.share.percent) / 100 : 0);

/** What a goal has so far in each wallet: what was put in it, and any share of a wallet it claims. */
export function savedIn(book: Book, basketId: string): Map<string, number> {
  const out = heldBy(book, basketId);
  const b = book.basket.get(basketId);
  const w = b?.savings?.share?.walletId;
  if (b && w) out.set(w, round((out.get(w) ?? 0) + claimOf(b, w, balances(book).get(w) ?? 0)));
  return out;
}

/** What is free to spend in a wallet. Below 0: money left a goal without saying which. */
export function freeIn(book: Book, walletId: string): number {
  const balance = balances(book).get(walletId) ?? 0;
  let free = balance;
  for (const b of book.baskets) {
    if (b.visibility === 'deleted' || !keeps(b)) continue;
    free -= heldBy(book, b.id).get(walletId) ?? 0;
    free -= claimOf(b, walletId, balance);
  }
  return round(free);
}

// ---- debts and investments

/** Everything linked to a basket, as money that came from it and money that went to it. */
function flows(book: Book, basketId: string) {
  const from: { e: Entry; n: number }[] = [];
  const to: { e: Entry; n: number }[] = [];
  for (const item of book.itemsIn.get(basketId) ?? []) {
    for (const e of book.entriesFrom.get(item.id) ?? []) if (e.type === 'in' || e.type === 'off_book') from.push({ e, n: amountForItem(book, e, item, 'source') });
    for (const e of book.entriesFor.get(item.id) ?? []) if (e.type !== 'in') to.push({ e, n: amountForItem(book, e, item, 'for') });
  }
  return { from, to };
}

export interface DebtFigures {
  /** What was borrowed, or lent. */
  amount: number;
  interest: number;
  paid: number;
  /** Below 0: more was paid than is owed. */
  left: number;
  /** The interest in each payment, by entry ID. */
  interestIn: Map<string, number>;
}

/** Where a debt stands on a day. Works for money you owe, money owed to you, and what you owe yourself. */
export function debtFigures(book: Book, basketId: string, asOf: Day): DebtFigures {
  const basket = book.basket.get(basketId)!;
  const { from, to } = flows(book, basketId);
  const owe = basket.debt?.direction !== 'owed';
  const upTo = (x: { e: Entry }) => x.e.day <= asOf;
  const lent = (owe ? from : to).filter(upTo);
  const payments = (owe ? to : from).filter(upTo);
  const amount = sum(lent.map((x) => x.n));
  const paid = sum(payments.map((x) => x.n));

  const terms = basket.debt?.interest;
  const start = basket.startsOn ?? lent[0]?.e.day ?? asOf;
  let interest = 0;
  let splits = new Map<string, Split>();
  if (terms && terms.rate > 0 && amount > 0) {
    const replay = replayDebt(
      { principalAmount: amount, startDate: localDate(start), interest: { rate: terms.rate, ratePeriod: terms.ratePeriod, method: terms.method, compounding: terms.method === 'compound' ? (terms.compounding ?? 'monthly') : null, startDate: localDate(terms.startsOn ?? start) } },
      payments.map(({ e, n }) => ({ id: e.id, amount: n, date: localDate(e.day), createdAt: e.at?.toDate?.() ?? null })),
      localDate(asOf),
    );
    interest = replay.state.interestAccrued;
    splits = replay.splits;
  }
  const interestIn = new Map<string, number>();
  for (const { e } of payments) {
    const worked = splits.get(e.id)?.toInterest ?? 0;
    const real = e.interest ?? worked;
    // The lender's own figure wins, and what is owed moves with it.
    interest += real - worked;
    interestIn.set(e.id, real);
  }
  interest = round(interest);
  return { amount, interest, paid, left: round(amount + interest - paid), interestIn };
}

export interface InvestmentFigures {
  putIn: number;
  returned: number;
  /** Returned divided by put in. null when nothing was put in. */
  recovered: number | null;
  stillToRecover: number;
  profit: number;
}

export function investmentFigures(book: Book, basketId: string): InvestmentFigures {
  const { from, to } = flows(book, basketId);
  const putIn = sum(to.map((x) => x.n));
  const returned = sum(from.map((x) => x.n));
  return { putIn, returned, recovered: putIn > 0 ? returned / putIn : null, stillToRecover: round(Math.max(0, putIn - returned)), profit: round(Math.max(0, returned - putIn)) };
}

// ---- where money came from

const inPeriod = (periods: Period[], month: Month, period: Period | null) => period == null || (periods.length ? periods.includes(period) : month === period);

/** What came in from a source, and what was spent or saved from it. */
export function sourceFigures(book: Book, itemId: string, period: Period | null = null): { got: number; used: number; left: number } {
  const list = (book.entriesFrom.get(itemId) ?? []).filter((e) => inPeriod(e.sourcePeriods, e.month, period));
  const got = sum(list.filter((e) => e.type === 'in').map((e) => e.toAmount ?? e.amount));
  const used = sum(list.filter((e) => e.fromWalletId).map((e) => e.amount + e.fee));
  return { got, used, left: round(got - used) };
}

// ---- a month

export interface MonthFigures {
  income: number;
  spending: number;
  /** The part of spending with no line behind it. */
  unplanned: number;
  /** Of unplanned, what was an emergency. */
  emergencies: number;
  /** Entries left out because no exchange rate is known for them. */
  unrated: string[];
}

/** Starts and write-offs of debts and investments: never income or spending. */
const START_OR_END = new Set<Entry['reason']>(['already_owed', 'before_dredda', 'kept_by_lender', 'written_off', 'pay_myself_back', 'let_go']);

/** Money in and out in a month, in the home currency. The type of the basket decides what counts. */
export function monthFigures(book: Book, month: Month): MonthFigures {
  let income = 0;
  let spending = 0;
  let unplanned = 0;
  let emergencies = 0;
  const unrated: string[] = [];
  const interestOf = (b: Basket, e: Entry) => debtFigures(book, b.id, e.day).interestIn.get(e.id) ?? 0;
  for (const e of book.active) {
    if (e.month !== month || e.type === 'adjustment') continue;
    const home = (n: number): number => {
      const x = n === 0 ? 0 : inHome(book, n, currencyOfEntry(book, e), e.day, e.rateToBase);
      if (x == null && !unrated.includes(e.id)) unrated.push(e.id);
      return x ?? 0;
    };
    spending += home(e.fee);
    const target = basketOfItem(book, e.forItemId);
    const source = basketOfItem(book, e.sourceItemId);
    if (e.type === 'in') {
      if (e.refund) spending -= home(e.amount);
      else if (!source || source.type === 'income' || source.type === 'investment') income += home(e.amount);
      else if (source.type === 'debt' && source.debt?.direction === 'owed') income += home(interestOf(source, e));
      continue;
    }
    if (e.type === 'out' || e.type === 'off_book') {
      if (START_OR_END.has(e.reason)) continue;
      if (e.type === 'out' && !e.forItemId) {
        const n = home(e.amount);
        spending += n;
        unplanned += n;
        if (e.unplannedWhy === 'emergency') emergencies += n;
      } else if (target?.type === 'spending' || target?.type === 'savings') spending += home(e.amount);
      else if (target?.type === 'debt' && target.debt?.direction !== 'owed') spending += home(interestOf(target, e));
    }
  }
  return { income: round(income), spending: round(spending), unplanned: round(unplanned), emergencies: round(emergencies), unrated };
}

// ---- unexplained money

/** What balance checks found and nothing has explained, by wallet. Below 0 is missing, above 0 is extra. Accepted money is left out. */
export function unexplainedIn(book: Book): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of book.active) {
    if (e.reason !== 'unexplained') continue;
    for (const [w, n] of effectOf(e)) out.set(w, round((out.get(w) ?? 0) + n));
  }
  return out;
}

/** The unexplained entries a back-dated entry might explain: same wallet, from a check on or after its day. Dredda must ask. */
export function mightExplain(book: Book, e: Entry): Entry[] {
  const effect = effectOf(e);
  return book.active.filter((u) => u.reason === 'unexplained' && u.day >= e.day && [...effectOf(u)].some(([w, n]) => Math.sign(effect.get(w) ?? 0) === Math.sign(n)));
}

export const monthsWithEntries = (book: Book): Month[] => [...new Set(book.active.map((e) => e.month || monthOf(e.day)))].sort();
