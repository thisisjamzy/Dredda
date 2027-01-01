// What every save shares: the day and time an entry happened, the line that
// stands for an income, a loan or an investment, and amounts in other
// currencies. Each save gathers its changes in a Draft and saves them
// together (src/core/ledger/client/draft.ts).

import { Timestamp } from 'firebase/firestore';
import { dayFromDate, type Day, type Entry, type Every, type Item, type Month } from '@/src/core/ledger';
import { Draft, todayHere, type Undo } from '@/src/core/ledger/client';
import { debtIdOfKey, isDebtKey } from '@/src/core/shared/budget/funding';
import { investmentIdOfKey } from '@/src/core/shared/budget/otherIncome';

export { dayFromDate, Draft, todayHere, type Undo };
export type { Day, Entry, Item, Month };

export const noUndo: Undo = async () => {};

/** When it happened: the day, and the time on it. A day on its own keeps the time it is saved. */
export function when(date: Date, at?: Date | null): { day: Day; at: Timestamp } {
  const day = dayFromDate(date);
  const now = new Date();
  const time = at ?? (date.getHours() || date.getMinutes() ? date : new Date(date.getFullYear(), date.getMonth(), date.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()));
  return { day, at: Timestamp.fromDate(time) };
}

export type Side = 'in' | 'out' | 'hold';

/**
 * The line of a debt, an investment or a savings basket that takes one side
 * of its money, made when it has none. A dated or repeating repayment is a
 * plan of its own, never this.
 */
export function sideLine(d: Draft, basketId: string, side: Side): string {
  const b = d.basketOf(basketId);
  const all = d.itemsIn(basketId).filter((i) => i.direction === side);
  const plain = b.type === 'debt' ? all.filter((i) => !i.repeat?.length && (side === loanSide(d, basketId) || !i.dueDate)) : all;
  if (plain[0]) return plain[0].id;
  const owed = b.debt?.direction === 'owed';
  const words = b.type === 'debt' ? { in: owed ? 'paid back to you' : 'money borrowed', out: owed ? 'money lent' : 'repayments', hold: 'put back' } : { in: 'returns', out: 'money put in', hold: 'savings' };
  return d.addItem({ id: `${basketId}:${side}`, basketId, name: side === 'hold' ? b.name : `${b.name}, ${words[side]}`, direction: side, repeat: [] }).id;
}

export const loanSide = (d: Draft, debtId: string): 'in' | 'out' => (d.basketOf(debtId).debt?.direction === 'owed' ? 'out' : 'in');
export const backSide = (d: Draft, debtId: string): 'in' | 'out' => (loanSide(d, debtId) === 'in' ? 'out' : 'in');

/** The line an income key stands for: an income's own, a loan's, or an investment's returns. */
export function sourceLine(d: Draft, key: string | null | undefined): string | null {
  if (!key) return null;
  if (isDebtKey(key)) return sideLine(d, debtIdOfKey(key)!, 'in');
  const v = investmentIdOfKey(key);
  if (v) return sideLine(d, v, 'in');
  return d.hasItem(key) ? key : null;
}

/** What an entry in a wallet that is not in the home currency keeps: what you paid for the money when it was exchanged, else the day's rate. */
export function rateFor(d: Draft, walletId: string | null, day: Day): Pick<Entry, 'rateToBase' | 'rateSource'> {
  const currency = d.currencyOf(walletId);
  const home = d.book.ledger.homeCurrency;
  if (!walletId || currency === home) return { rateToBase: null, rateSource: null };
  const last = d.book.active.filter((e) => e.type === 'transfer' && e.toWalletId === walletId && e.toAmount != null && e.day <= day && d.currencyOf(e.fromWalletId) === home).at(-1);
  if (last) return { rateToBase: last.amount / last.toAmount!, rateSource: 'own' };
  const market = d.book.rateOn?.(currency, day) ?? null;
  return { rateToBase: market, rateSource: market == null ? null : 'market' };
}

/** How much of a line in another currency an amount pays. null when they are the same. */
export function forAmountOf(d: Draft, walletId: string | null, itemId: string | null, amount: number, day: Day): number | null {
  if (!itemId || !walletId) return null;
  const item = d.itemOf(itemId);
  const to = item.currency ?? d.basketOf(item.basketId).currency;
  const from = d.currencyOf(walletId);
  if (from === to || item.direction === 'hold') return null;
  const home = d.book.ledger.homeCurrency;
  const rate = (c: string) => (c === home ? 1 : (d.book.rateOn?.(c, day) ?? null));
  const [a, b] = [rate(from), rate(to)];
  return a == null || b == null ? null : (amount * a) / b;
}

/** Everything about an entry's wallet currency, filled in. */
export function inCurrency(d: Draft, e: { walletId: string | null; itemId: string | null; amount: number; day: Day }): Pick<Entry, 'rateToBase' | 'rateSource' | 'forAmount'> {
  return { ...rateFor(d, e.walletId, e.day), forAmount: forAmountOf(d, e.walletId, e.itemId, e.amount, e.day) };
}

export const EVERY_OF: Record<string, Every> = { weekly: 'week', biweekly: 'two_weeks', monthly: 'month', yearly: 'year', quarterly: 'quarter', daily: 'day' };

/** One schedule from a day on, in the ledger's words. */
export const repeatFrom = (first: Day, every: Every, until: Day | null = null) => ({ from: first, every, days: every === 'month' || every === 'quarter' || every === 'year' ? [Number(first.slice(8))] : [], until });
