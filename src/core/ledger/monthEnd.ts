// The figures a month keeps once it is closed. Pure.

import { basketFigures } from './basketFigures';
import { bookOf, type Book } from './book';
import { lastDay, monthOf } from './days';
import { balances, debtFigures, investmentFigures, savedIn, wrongBalances } from './figures';
import { round } from './make';
import type { Basket, Day, Month, MonthRecord } from './types';

/** Why a month cannot be closed, or null. */
export function closeRefusal(book: Book, month: Month, today: Day): string | null {
  if (month >= monthOf(today)) return 'This month is not over yet.';
  if (book.closed.has(month)) return 'This month is already closed.';
  const wrong = wrongBalances(book);
  if (wrong.length) return `The balance of ${wrong.map((w) => book.wallet.get(w.walletId)!.name).join(', ')} does not match its entries.`;
  return null;
}

/**
 * Each basket keeps its own lines only, not those of baskets inside it, so
 * adding baskets up never counts one twice. `total`, at the end of the
 * month: what is owed, what is saved, or what an investment still holds.
 */
export function monthEnd(book: Book, month: Month): { wallets: Record<string, number>; baskets: NonNullable<MonthRecord['baskets']> } {
  const end = lastDay(month);
  const then = bookOf({ ...book, entries: book.entries.filter((e) => e.day <= end) });
  const alone: Book = { ...book, inside: new Map() };
  const figures = (b: Basket) => {
    const f = basketFigures(alone, b.id, month, end);
    const sum = { spending: f.spending, income: f.income, savings: f.saving, debt: f.repaying, investment: f.investing, transfer: null }[b.type];
    const invested = b.type === 'investment' ? investmentFigures(then, b.id) : null;
    const total = b.type === 'debt' ? debtFigures(then, b.id, end).left : b.type === 'savings' ? [...savedIn(then, b.id).values()].reduce((n, x) => n + x, 0) : invested ? invested.putIn - invested.returned : null;
    return { planned: round(sum?.planned ?? 0), actual: round(sum?.done ?? 0), total: total == null ? null : round(total) };
  };
  return { wallets: Object.fromEntries(balances(then)), baskets: Object.fromEntries(book.baskets.filter((b) => b.visibility !== 'deleted').map((b) => [b.id, figures(b)])) };
}
