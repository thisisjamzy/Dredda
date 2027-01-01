// One action, gathered up and saved together, with its undo worked out from
// what was there before. Every save a button makes goes through this.

import { Timestamp } from 'firebase/firestore';
import type { Book } from '../book';
import { changeId, makeBasket, makeCategory, makeChange, makeEntry, makeItem, settle } from '../make';
import { Refused, type Together } from '../store';
import type { Basket, Category, Change, Entry, Item, Period, Wallet } from '../types';
import { openLedger, todayHere } from './current';

/** The uid is there because pages have always passed it. The open ledger knows who is saving. */
export type Undo = (uid?: string) => Promise<void>;

export const newId = () => crypto.randomUUID();

const EDITABLE = ['type', 'day', 'at', 'month', 'fromWalletId', 'toWalletId', 'amount', 'toAmount', 'fee', 'forItemId', 'forPeriods', 'forAmount', 'sourceItemId', 'sourcePeriods', 'sourceHow', 'refund', 'categoryId', 'description', 'unplannedWhy', 'incomeKind', 'interest', 'reason', 'explainsIds', 'rateToBase', 'rateSource', 'groupId'] as const;

/** Waits a moment for the save to come back on the screen's own records, so what follows it, such as Undo, sees it. */
async function arrived(before: Book): Promise<void> {
  for (let n = 0; n < 30; n++) {
    await new Promise((done) => setTimeout(done, 50));
    try {
      if (openLedger().book !== before) return;
    } catch {
      return;
    }
  }
}

export class Draft {
  readonly ledger = openLedger();
  readonly book: Book = this.ledger.book;
  private baskets = new Map<string, Basket>();
  private items = new Map<string, Item>();
  private changes = new Map<string, Change>();
  private categories = new Map<string, Category>();
  private wallets = new Map<string, Wallet>();
  private entries = new Map<string, { before: Entry | null; after: Entry }>();

  get stamp() {
    return { by: this.ledger.uid, now: Timestamp.now() };
  }

  // ---- what is there, with what this action has already changed

  basketOf(id: string): Basket {
    const b = this.baskets.get(id) ?? this.book.basket.get(id);
    if (!b) throw new Refused('That basket no longer exists.');
    return b;
  }
  itemOf(id: string): Item {
    const i = this.items.get(id) ?? this.book.item.get(id);
    if (!i) throw new Refused('That line no longer exists.');
    return i;
  }
  hasItem(id: string | null | undefined): id is string {
    return Boolean(id && (this.items.has(id) || this.book.item.has(id)));
  }
  itemsIn(basketId: string): Item[] {
    const all = new Map(this.book.items.map((i) => [i.id, i]));
    for (const i of this.items.values()) all.set(i.id, i);
    return [...all.values()].filter((i) => i.basketId === basketId && i.visibility !== 'deleted');
  }
  entryOf(id: string): Entry {
    const e = this.entries.get(id)?.after ?? this.book.entries.find((x) => x.id === id);
    if (!e) throw new Refused('This entry is no longer there.');
    return e;
  }
  changeOf(id: string): Change | null {
    return this.changes.get(id) ?? this.book.changes.find((c) => c.id === id) ?? null;
  }
  currencyOf(walletId: string | null): string {
    return (walletId && this.book.wallet.get(walletId)?.currency) || this.book.ledger.homeCurrency;
  }

  // ---- what to change

  addBasket(g: Parameters<typeof makeBasket>[0]): Basket {
    const b = makeBasket(g, this.stamp);
    this.baskets.set(b.id, b);
    return b;
  }
  setBasket(id: string, patch: Partial<Basket>): Basket {
    const b = { ...this.basketOf(id), ...patch };
    this.baskets.set(id, b);
    return b;
  }
  addItem(g: Parameters<typeof makeItem>[0]): Item {
    const i = makeItem(g, this.stamp);
    this.items.set(i.id, i);
    return i;
  }
  setItem(id: string, patch: Partial<Item>): Item {
    const i = { ...this.itemOf(id), ...patch };
    this.items.set(id, i);
    return i;
  }
  /** A wallet's own details. */
  setWallet(id: string, patch: Partial<Omit<Wallet, 'balance' | 'lastEntryId' | 'currency'>>): void {
    const w = this.wallets.get(id) ?? this.book.wallet.get(id);
    if (!w) throw new Refused('This wallet no longer exists.');
    this.wallets.set(id, { ...w, ...patch });
  }
  addCategory(g: Parameters<typeof makeCategory>[0]): Category {
    const c = makeCategory(g, this.stamp);
    this.categories.set(c.id, c);
    return c;
  }
  setCategory(id: string, patch: Partial<Category>): void {
    const c = this.categories.get(id) ?? this.ledger.categories.find((x) => x.id === id);
    if (!c) throw new Refused('That category no longer exists.');
    this.categories.set(id, { ...c, ...patch });
  }
  /** What is different for a period. What was already said of it, and not changed here, stays. */
  setChange(g: Parameters<typeof makeChange>[0]): Change {
    const c = makeChange(g, this.stamp);
    const before = this.changeOf(c.id);
    const keep = before && before.status === 'active' && before.kind === c.kind && c.kind === 'changed' ? { due: before.due, amount: before.amount, paidBy: before.paidBy, note: before.note } : {};
    const next = { ...c, ...keep, ...Object.fromEntries(Object.entries(g).filter(([, v]) => v !== undefined)), id: c.id } as Change;
    this.changes.set(c.id, next);
    return next;
  }
  undoChange(id: string): void {
    const c = this.changeOf(id);
    if (c && c.status === 'active') this.changes.set(id, { ...c, status: 'undone' });
  }
  /** Takes back a state (skipped, closed, missed) a period was given. */
  clearState(about: string, period: Period, kinds: Change['kind'][] = ['skipped', 'closed', 'missed', 'before_dredda']): void {
    const c = this.changeOf(changeId('skipped', about, period));
    if (c && kinds.includes(c.kind)) this.undoChange(c.id);
  }
  addEntry(g: Omit<Parameters<typeof makeEntry>[0], 'id'> & { id?: string }): Entry {
    const e = makeEntry({ ...g, id: g.id ?? newId() }, this.stamp);
    this.entries.set(e.id, { before: null, after: e });
    return e;
  }
  /** Its due day is found again when what it is for changes. */
  setEntry(id: string, patch: Partial<Entry>): Entry {
    const at = this.entries.get(id);
    const now = this.entryOf(id);
    const fresh = {
      ...(patch.forPeriods === undefined && ((patch.forItemId !== undefined && patch.forItemId !== now.forItemId) || (patch.month && patch.month !== now.month && now.forPeriods.length === 1 && now.forPeriods[0] === now.month)) ? { forPeriods: [] } : {}),
      ...(patch.sourcePeriods === undefined && ((patch.sourceItemId !== undefined && patch.sourceItemId !== now.sourceItemId) || (patch.month && patch.month !== now.month && now.sourcePeriods.length === 1 && now.sourcePeriods[0] === now.month)) ? { sourcePeriods: [] } : {}),
    };
    const after = settle({ ...now, ...patch, ...fresh });
    this.entries.set(id, { before: at ? at.before : now, after });
    return after;
  }
  /** An entry goes with everything recorded with it. */
  removeEntry(id: string): void {
    const e = this.entryOf(id);
    for (const x of this.withGroup(e)) this.setEntry(x.id, { status: 'deleted' });
  }
  restoreEntry(id: string): void {
    for (const x of this.withGroup(this.entryOf(id))) this.setEntry(x.id, { status: 'active' });
  }
  private withGroup(e: Entry): Entry[] {
    return e.groupId ? this.book.entries.filter((x) => x.groupId === e.groupId) : [e];
  }

  get empty(): boolean {
    return !this.baskets.size && !this.items.size && !this.changes.size && !this.categories.size && !this.wallets.size && !this.entries.size;
  }

  async save(): Promise<Undo> {
    if (this.empty) return async () => {};
    const all: Together = { baskets: [...this.baskets.values()], items: [...this.items.values()], changes: [...this.changes.values()], categories: [...this.categories.values()], wallets: [...this.wallets.values()], entries: [...this.entries.values()] };
    await this.ledger.store.commit(all, this.book, todayHere());
    const before = this.book;
    await arrived(before);
    const was = { categories: this.ledger.categories };
    return async () => {
      const d = new Draft();
      for (const b of all.baskets!) d.baskets.set(b.id, before.basket.get(b.id) ?? { ...b, visibility: 'deleted' });
      for (const i of all.items!) d.items.set(i.id, before.item.get(i.id) ?? { ...i, visibility: 'deleted' });
      for (const c of all.changes!) d.changes.set(c.id, before.changes.find((x) => x.id === c.id) ?? { ...c, status: 'undone' });
      for (const c of all.categories!) d.categories.set(c.id, was.categories.find((x) => x.id === c.id) ?? { ...c, visibility: 'deleted' });
      for (const w of all.wallets!) d.wallets.set(w.id, before.wallet.get(w.id)!);
      for (const e of all.entries!) {
        const now = d.entryOf(e.after.id);
        const after = e.before ? { ...now, status: e.before.status, ...Object.fromEntries(EDITABLE.map((k) => [k, e.before![k]])) } : { ...now, status: 'deleted' as const };
        d.entries.set(now.id, { before: now, after: settle(after) });
      }
      await d.save();
    };
  }
}
