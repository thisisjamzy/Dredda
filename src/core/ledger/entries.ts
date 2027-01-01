// What an entry does to wallets, and what Dredda refuses to save. Pure.

import { currencyOfEntry, currencyOfItem, type Book } from './book';
import { monthOf } from './days';
import { round } from './make';
import type { Direction, Entry } from './types';

/** What an entry does to each wallet. Empty when nothing moves. */
export function effectOf(e: Entry): Map<string, number> {
  const out = new Map<string, number>();
  if (e.status !== 'active' || e.type === 'off_book' || e.type === 'set_aside') return out;
  const add = (wallet: string | null, n: number) => {
    if (wallet) out.set(wallet, round((out.get(wallet) ?? 0) + n));
  };
  add(e.fromWalletId, -(e.amount + e.fee));
  add(e.toWalletId, e.toAmount ?? e.amount);
  return out;
}

/** What changing an entry does to each wallet: the old effect off, the new one on. null on either side for a new or removed entry. */
export function effectOfChange(before: Entry | null, after: Entry | null): Map<string, number> {
  const out = new Map<string, number>();
  for (const [w, n] of before ? effectOf(before) : []) out.set(w, round((out.get(w) ?? 0) - n));
  for (const [w, n] of after ? effectOf(after) : []) out.set(w, round((out.get(w) ?? 0) + n));
  for (const [w, n] of out) if (n === 0) out.delete(w);
  return out;
}

const FOR: Record<Entry['type'], Direction[]> = { in: ['hold', 'out'], out: ['out'], transfer: ['hold', 'move'], set_aside: ['hold'], off_book: ['out', 'hold'], adjustment: [] };
const SOURCE: Record<Entry['type'], Direction[]> = { in: ['in'], out: ['in', 'hold'], transfer: ['in', 'hold'], set_aside: ['in', 'hold'], off_book: ['in'], adjustment: [] };

/**
 * Why an entry cannot be saved, in plain words, or null when it can.
 * `stored` is the entry as it is now, when this is an edit: it keeps its
 * link to a line deleted since.
 */
export function refusal(book: Book, e: Entry, stored: Entry | null = null): string | null {
  const { fromWalletId: from, toWalletId: to } = e;
  if (!Number.isFinite(e.amount) || e.amount <= 0 || (e.toAmount != null && !(e.toAmount > 0))) return 'The amount must be more than 0.';
  if (!(e.fee >= 0)) return 'The fee cannot be less than 0.';
  if (e.type === 'in' && (from || !to)) return 'Money in needs the wallet it reached, and no other.';
  if (e.type === 'out' && (!from || to)) return 'Money out needs the wallet it left, and no other.';
  if (e.type === 'transfer' && (!from || !to || from === to)) return 'A transfer needs two different wallets.';
  if (e.type === 'set_aside' && (!from || from !== to)) return 'Setting money aside stays inside one wallet.';
  if (e.type === 'set_aside' && !e.forItemId && !e.sourceItemId) return 'Say what the money is kept for.';
  if (e.type === 'off_book' && (from || to)) return 'Money paid outside Dredda has no wallet.';
  if (e.type === 'off_book' && !e.forItemId && !e.sourceItemId) return 'Say what this was for, or where it came from.';
  if (e.type === 'adjustment' && Boolean(from) === Boolean(to)) return 'An adjustment is about one wallet.';
  if (e.fee > 0 && !from) return 'A fee needs the wallet it was taken from.';
  for (const id of [from, to]) if (id && !book.wallet.has(id)) return 'This wallet no longer exists.';
  if (e.type === 'transfer' && e.toAmount == null && book.wallet.get(from!)!.currency !== book.wallet.get(to!)!.currency) return 'Give the amount received too.';

  for (const [id, allowed, side] of [[e.forItemId, FOR[e.type], 'for'], [e.sourceItemId, SOURCE[e.type], 'source']] as const) {
    if (!id) continue;
    const item = book.item.get(id);
    if (!item || (item.visibility === 'deleted' && id !== (side === 'for' ? stored?.forItemId : stored?.sourceItemId))) return 'The line this is linked to no longer exists.';
    if (!allowed.includes(item.direction)) return side === 'for' ? `This cannot be for "${item.name}".` : `This cannot come from "${item.name}".`;
    if (e.type === 'in' && side === 'for' && item.direction === 'out' && !e.refund) return 'Money in for something you bought must be marked as a refund.';
    const currency = item.direction === 'hold' && to ? book.wallet.get(to)!.currency : currencyOfEntry(book, e);
    if (item.direction !== 'hold' && e.type !== 'off_book' && currency !== currencyOfItem(book, item) && e.forAmount == null) return `Say how much of "${item.name}" this is, in ${currencyOfItem(book, item)}.`;
  }
  if (e.refund && e.type !== 'in') return 'A refund is money in.';
  if (e.interest != null && (e.interest < 0 || e.interest > e.amount)) return 'The interest cannot be more than the amount.';
  const closed = [e.month, monthOf(e.day)].find((m) => book.closed.has(m));
  if (closed) return 'That month is closed. Record it in the open month, with a note.';
  return null;
}

/** Why an edit cannot be saved, or null. `stored` is the entry as it is now, `seen` the version the person started from. */
export function editRefusal(book: Book, stored: Entry, seen: number, next: Entry): string | null {
  if (stored.version !== seen) return 'Someone else changed this. Look again.';
  if ([stored.month, monthOf(stored.day)].some((m) => book.closed.has(m))) return 'That month is closed. Record it in the open month, with a note.';
  return next.status === 'deleted' ? null : refusal(book, next, stored);
}

/** An unexplained entry after some of it is explained: lower, or deleted when nothing is left. */
export function explain(unexplained: Entry, amount: number): Entry {
  if (unexplained.type !== 'adjustment' || unexplained.status !== 'active') throw new Error('Only unexplained money can be explained.');
  const left = round(unexplained.amount - amount);
  if (left < 0) throw new Error('This explains more than is missing.');
  return { ...unexplained, version: unexplained.version + 1, ...(left === 0 ? { status: 'deleted' as const } : { amount: left }) };
}
