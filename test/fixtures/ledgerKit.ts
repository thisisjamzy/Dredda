// A small ledger to write cases with: made-up wallets, baskets and entries.
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase/firestore';
import {
  ALWAYS, balances, bookOf, choosePeriods, debtFigures, duesOf, editRefusal, explain, freeIn, heldBy, makeBasket, makeChange, makeEntry, makeItem, makeWallet, monthFigures, refusal, settle, sourceFigures,
  type Basket, type BasketType, type Book, type Change, type Direction, type Entry, type Every, type Item, type MonthRecord, type Wallet,
} from '../../src/core/ledger';

const now = Timestamp.fromDate(new Date('2026-12-31T12:00:00Z'));
export const stamp = { by: 'ama', now };

type ItemGiven = Partial<Item> & { plan?: number; every?: Every; first?: string };

export class Kit {
  wallets: Wallet[] = [];
  baskets: Basket[] = [];
  items: Item[] = [];
  entries: Entry[] = [];
  changes: Change[] = [];
  months: MonthRecord[] = [];
  history: Entry[] = [];
  rates: Record<string, number> = { USD: 600 };
  private n = 0;

  get book(): Book {
    return bookOf({ ledger: { homeCurrency: 'XAF' }, wallets: this.wallets, baskets: this.baskets, items: this.items, entries: this.entries, changes: this.changes, months: this.months, rateOn: (c) => this.rates[c] ?? null });
  }

  wallet(id: string, start = 0, currency = 'XAF') {
    this.wallets.push(makeWallet({ id, name: id, type: 'cash', currency }, stamp));
    if (start) this.entry({ id: `open:${id}`, type: 'adjustment', day: '2026-01-01', toWalletId: id, amount: start, reason: 'opening' });
  }

  basket(id: string, type: BasketType, g: Partial<Basket> = {}) {
    this.baskets.push(makeBasket({ id, name: id, type, currency: 'XAF', ...g }, stamp));
  }

  item(id: string, basketId: string, direction: Direction, { plan, every, first, ...g }: ItemGiven = {}) {
    const day = first ? Number(first.slice(8)) : 1;
    const days = every === 'twice_a_month' ? [15, 28] : every === 'month' || every === 'quarter' || every === 'year' ? [day] : [];
    this.items.push(makeItem({ id, basketId, name: id, direction, amounts: plan == null ? [] : [{ from: ALWAYS, amount: plan }], repeat: every ? [{ from: first!, every, days, until: null }] : [], ...g }, stamp));
  }

  /** Saves as the store will: the period chosen when none is named, and refused when it must be. */
  entry(g: Partial<Entry> & Pick<Entry, 'type' | 'day' | 'amount'>): string {
    const id = g.id ?? `e${++this.n}`;
    if (this.entries.some((e) => e.id === id)) return id;
    const e = makeEntry({ ...g, id }, stamp);
    const book = this.book;
    const why = refusal(book, e);
    if (why) throw new Refused(why);
    const pick = (itemId: string | null, given: string[]) => (itemId && !given.length && book.item.get(itemId)!.repeat?.length ? choosePeriods(book, book.item.get(itemId)!, e.day, e.month) : given);
    this.entries.push({ ...e, forPeriods: pick(e.forItemId, e.forPeriods), sourcePeriods: e.type === 'in' || e.type === 'off_book' ? pick(e.sourceItemId, e.sourcePeriods) : e.sourcePeriods });
    return id;
  }

  edit(id: string, seen: number, patch: Partial<Entry>) {
    const at = this.entries.findIndex((e) => e.id === id);
    const stored = this.entries[at];
    const next = settle({ ...stored, ...patch, version: stored.version + 1 });
    const why = editRefusal(this.book, stored, seen, next);
    if (why) throw new Refused(why);
    this.history.push(stored);
    this.entries[at] = next;
  }

  explain(id: string, amount: number) {
    const at = this.entries.findIndex((e) => e.id === id);
    this.entries[at] = explain(this.entries[at], amount);
  }

  change(g: Partial<Change> & Pick<Change, 'kind' | 'from'>) {
    const c = makeChange(g, stamp);
    this.changes = [...this.changes.filter((x) => x.id !== c.id), c];
  }

  balance = (w: string) => balances(this.book).get(w);
  held = (b: string, w?: string) => [...heldBy(this.book, b)].filter(([id]) => !w || id === w).reduce((n, [, x]) => n + x, 0);
  free = (w: string) => freeIn(this.book, w);
  dues = (id: string, until: string) => duesOf(this.book, this.items.find((i) => i.id === id)!, until);
  last = (id: string, until: string) => this.dues(id, until).dues.at(-1)!;
  month = (m: string) => monthFigures(this.book, m);
  left = (b: string, asOf = '2026-12-31') => debtFigures(this.book, b, asOf).left;
  source = (id: string, p: string | null = null) => sourceFigures(this.book, id, p);
  findItem = (id: string) => this.items.find((i) => i.id === id)!;
}

export class Refused extends Error {}
export const refused = (f: () => unknown, words?: RegExp) => assert.throws(f, (e: Error) => e instanceof Refused && (!words || words.test(e.message)));

/** Four wallets, a salary, electricity and two goals. */
export function base(): Kit {
  const d = new Kit();
  d.wallet('EVD', 300000);
  d.wallet('MTN', 100000);
  d.wallet('SAV');
  d.wallet('USD', 0, 'USD');
  d.basket('Pay', 'income');
  d.item('salary', 'Pay', 'in', { plan: 400000, every: 'month', first: '2026-01-25' });
  d.basket('Bills', 'spending');
  d.item('power', 'Bills', 'out', { plan: 20000, every: 'month', first: '2026-01-10' });
  d.basket('Roof', 'savings');
  d.item('roof', 'Roof', 'hold');
  d.basket('Trip', 'savings');
  d.item('trip', 'Trip', 'hold');
  return d;
}

export function withLoan(d: Kit, direction: 'owe' | 'owed' = 'owe') {
  const owe = direction === 'owe';
  d.basket('Loan', 'debt', { debt: { direction, toYourself: false, with: null, interest: null, priority: null, confidence: null } });
  d.item('lin', 'Loan', owe ? 'in' : 'out');
  d.item('rep', 'Loan', owe ? 'out' : 'in', { plan: 50000, every: 'month', first: '2026-11-15' });
}
