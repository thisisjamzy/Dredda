// Every save to a ledger. Each function is one Firestore transaction, so it
// happens whole or not at all, and two phones saving at once both count.
// The rules (firestore.rules, ledgers) check who, the shape and that a
// balance came with an entry. The sums are checked here.

import { doc, getDoc, getDocs, query, runTransaction, serverTimestamp, Timestamp, where, type Firestore, type Transaction } from 'firebase/firestore';
import { insideRefusal, itemRefusal } from '../basketFigures';
import { bookOf, type Book } from '../book';
import { monthOf } from '../days';
import { editRefusal, effectOfChange, explained, gapOf, refusal, withGap } from '../entries';
import { makeEntry, makeLedger, round, settle, type Stamp } from '../make';
import { closeRefusal, monthEnd } from '../monthEnd';
import { choosePeriods } from '../periods';
import type { Basket, Category, Change, Check, Day, Entry, History, Item, Ledger, Month, MonthRecord, Rates, Wallet } from '../types';
import { Refused } from './errors';
import { ledgerRef, listRef, personRef, recordRef, type Kind, type Records } from './paths';

/**
 * One transaction. When someone else saves the same record first, the rules
 * can refuse this one before Firestore thinks to try it again. So a refusal
 * is tried once more, on what is there now: the person is then told what
 * really happened, and someone who may not save is refused just the same.
 */
async function save<T>(db: Firestore, work: (t: Transaction) => Promise<T>): Promise<T> {
  try {
    return await runTransaction(db, work);
  } catch (e) {
    if ((e as { code?: string }).code !== 'permission-denied') throw e;
    return runTransaction(db, work);
  }
}

/** The rules may look at 20 other records for one save. Two are the person and the ledger. */
const LOOKS = 18;

/** The server's clock, so a phone with the wrong time cannot hide a change from the others. Saved as a Timestamp. */
const serverNow = () => serverTimestamp() as unknown as Timestamp;

const clean = <T extends object>(x: T): T => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as T;
const plain = (v: unknown): string => JSON.stringify(v, (_, x) => (x instanceof Timestamp ? `t${x.seconds}.${x.nanoseconds}` : x)) ?? '';
/** The fields that are about to change, as they were. null when nothing does. */
function changed<T extends object>(before: T, after: T): Partial<T> | null {
  const keys = (Object.keys(after) as (keyof T)[]).filter((k) => k !== 'updatedAt' && plain(before[k]) !== plain(after[k]));
  return keys.length ? (Object.fromEntries(keys.map((k) => [k, before[k] ?? null])) as Partial<T>) : null;
}

export interface StoreFor {
  db: Firestore;
  ledgerId: string;
  /** The person saving. */
  uid: string;
}

/** A ledger of their own for someone who has none, opened by default. */
export async function createLedger(db: Firestore, uid: string, g: Pick<Ledger, 'id' | 'name' | 'homeCurrency' | 'timeZone'> & { ownerName: string }): Promise<void> {
  await save(db, async (t) => {
    const person = await t.get(personRef(db, uid));
    if (!person.exists()) throw new Refused('Sign in again first.');
    if (person.data().ledgerId) return;
    t.set(ledgerRef(db, g.id), makeLedger(g, { by: uid, now: Timestamp.now() }));
    t.update(personRef(db, uid), { ledgerId: g.id });
  });
}

/** What one action changes. `before` is the entry as the person saw it, or null for a new one. */
export interface Together {
  baskets?: Basket[];
  items?: Item[];
  changes?: Change[];
  categories?: Category[];
  /** Details of wallets already there. Their balances only follow entries. */
  wallets?: Wallet[];
  entries?: { before: Entry | null; after: Entry }[];
}

export function openStore({ db, ledgerId, uid }: StoreFor) {
  const ref = <K extends Kind>(kind: K, id: string) => recordRef(db, ledgerId, kind, id);
  const newId = () => doc(listRef(db, ledgerId, 'history')).id;
  const stamp = (): Stamp => ({ by: uid, now: Timestamp.now() });

  async function read<K extends Kind>(t: Transaction, kind: K, ids: Iterable<string | null | undefined>): Promise<Map<string, Records[K]>> {
    const list = [...new Set([...ids].filter((id): id is string => Boolean(id)))];
    const got = await Promise.all(list.map((id) => t.get(ref(kind, id))));
    return new Map(got.filter((s) => s.exists()).map((s) => [s.id, { ...s.data()!, id: s.id } as Records[K]]));
  }

  function past(t: Transaction, recordId: string, kind: History['kind'], before: object | null, report: object | null = null, id = newId()) {
    t.set(ref('history', id), { id, recordId, kind, before: before as History['before'], report: report as History['report'], at: serverNow(), by: uid });
  }

  /** The records a save depends on, read inside it: what the phone has may be old. */
  async function around(t: Transaction, entries: Entry[]): Promise<Book> {
    const walletIds = entries.flatMap((e) => [e.fromWalletId, e.toWalletId]);
    const months = entries.flatMap((e) => [e.month, monthOf(e.day)]);
    const [wallets, items, monthRecords, ledger] = await Promise.all([read(t, 'wallets', walletIds), read(t, 'items', entries.flatMap((e) => [e.forItemId, e.sourceItemId])), read(t, 'months', months), t.get(ledgerRef(db, ledgerId))]);
    if (!ledger.exists()) throw new Refused('This ledger no longer exists.');
    const baskets = await read(t, 'baskets', [...items.values()].map((i) => i.basketId));
    return bookOf({ ledger: ledger.data(), wallets: [...wallets.values()], items: [...items.values()], baskets: [...baskets.values()], months: [...monthRecords.values()], entries: [], changes: [] });
  }

  interface Move {
    before: Entry | null;
    after: Entry;
  }

  /**
   * Saves entries with everything that follows from them: the gaps they
   * explain, each wallet's balance, and the history of what was there.
   */
  function saveEntries(t: Transaction, book: Book, moves: Move[], gaps: Map<string, Entry>, today: Day, kind: History['kind'] = 'edited', newWallets = new Map<string, Wallet>()) {
    const now = new Map(gaps);
    const extra: Entry[] = [];
    for (const m of moves) {
      const ids = new Set([...(m.before?.status === 'active' ? m.before.explainsIds : []), ...(m.after.status === 'active' ? m.after.explainsIds : [])]);
      if (!ids.size) continue;
      const mine = [...ids].map((id) => now.get(id)).filter((g): g is Entry => Boolean(g));
      for (const [id, gap] of explained(mine, m.before, m.after)) {
        const g = now.get(id)!;
        if (gap === gapOf(g)) continue;
        if (!book.closed.has(monthOf(g.day)) && !book.closed.has(g.month)) now.set(id, settle(withGap(g, gap)));
        // The gap is in a closed month, which never changes: the rest of it is undone with a second one today.
        else extra.push(makeEntry({ ...withGap({ ...g, explainsIds: [] }, round(gap - gapOf(g))), id: `${g.id}:${m.after.id}:${m.after.version}`, day: today, month: monthOf(today), at: Timestamp.now(), version: 1, status: 'active', description: 'Explained after its month was closed', createdBy: uid, createdAt: Timestamp.now(), updatedBy: uid }, stamp()));
      }
    }
    for (const [id, g] of now) if (g !== gaps.get(id)) moves = [...moves, { before: gaps.get(id)!, after: { ...g, version: gaps.get(id)!.version + 1 } }];
    moves = [...moves, ...extra.map((after) => ({ before: null, after }))];

    const months = new Set(moves.flatMap(({ before, after }) => [before, after].flatMap((e) => (e ? [e.month, monthOf(e.day)] : []))));
    const effect = new Map<string, { n: number; by: string }>();
    for (const { before, after } of moves) for (const [w, n] of effectOfChange(before, after)) effect.set(w, { n: round((effect.get(w)?.n ?? 0) + n), by: after.id });
    if (effect.size + months.size > LOOKS) throw new Refused('That is too much for one save. Save it in smaller parts.');

    for (const { before, after } of moves) {
      const next = { ...after, updatedBy: uid };
      t.set(ref('entries', after.id), clean({ ...next, updatedAt: serverNow() }));
      if (before) past(t, `entries/${after.id}`, after.status === 'deleted' && before.status === 'active' ? 'deleted' : kind, changed(before, next), null, `entries_${after.id}_${before.version}`);
    }
    for (const [id, { n, by }] of effect) {
      if (!n) continue;
      const w = newWallets.get(id) ?? book.wallet.get(id);
      if (!w) throw new Refused('This wallet no longer exists.');
      const next = { balance: round(w.balance + n), lastEntryId: by, updatedAt: serverNow() };
      if (newWallets.has(id)) newWallets.set(id, { ...w, ...next });
      else t.update(ref('wallets', id), next);
    }
  }

  const gapsOf = async (t: Transaction, entries: Entry[]) => {
    const gaps = await read(t, 'entries', entries.flatMap((e) => e.explainsIds));
    for (const g of gaps.values()) if (g.type !== 'adjustment' || (g.reason !== 'unexplained' && g.reason !== 'accepted')) throw new Refused('Only money a balance check found can be explained.');
    return gaps;
  };

  /**
   * New entries, one or a group. `seen` is what the phone has: it finds the
   * due day each one pays, when the person did not say. An entry already
   * saved is the same save sent twice, and nothing happens: returns false.
   */
  async function recordEntries(given: Entry[], seen: Book, today: Day): Promise<boolean> {
    const pick = (e: Entry, itemId: string | null, set: string[]) => {
      const i = itemId && !set.length ? seen.item.get(itemId) : null;
      return i ? choosePeriods(seen, i, e.day, e.month) : set;
    };
    const entries = given.map((e) => settle({ ...e, version: 1, status: 'active', createdBy: uid, updatedBy: uid, forPeriods: pick(e, e.forItemId, e.forPeriods), sourcePeriods: e.type === 'in' || e.type === 'off_book' ? pick(e, e.sourceItemId, e.sourcePeriods) : e.sourcePeriods }));
    if (!entries.length) return false;
    if (new Set(entries.map((e) => e.id)).size !== entries.length) throw new Refused('Two of these are the same entry.');
    return save(db, async (t) => {
      const there = await read(t, 'entries', entries.map((e) => e.id));
      if (there.size === entries.length) return false;
      if (there.size) throw new Refused('Part of this is already saved. Look again.');
      const gaps = await gapsOf(t, entries);
      const book = await around(t, [...entries, ...gaps.values()]);
      for (const e of entries) {
        const no = refusal(book, e);
        if (no) throw new Refused(no);
        if (e.explainsIds.some((id) => !gaps.has(id))) throw new Refused('What this explains no longer exists.');
      }
      saveEntries(t, book, entries.map((after) => ({ before: null, after })), gaps, today);
      return true;
    });
  }

  /** What an edit may change. The rest belongs to the save. */
  type EntryPatch = Partial<Omit<Entry, 'id' | 'version' | 'status' | 'walletIds' | 'createdBy' | 'createdAt' | 'updatedBy' | 'updatedAt' | 'checkId' | 'batchId'>>;

  /** An edit. `version` is the one the person was looking at. */
  async function editEntry(id: string, version: number, patch: EntryPatch, today: Day): Promise<void> {
    await save(db, async (t) => {
      const before = (await read(t, 'entries', [id])).get(id);
      if (!before || before.status === 'deleted') throw new Refused('This was deleted. Look again.');
      const after = settle({ ...before, ...clean(patch), id, version: before.version + 1 });
      if (!changed({ ...before, version: 0 }, { ...after, version: 0 })) return;
      if (before.checkId && (after.type !== 'adjustment' || after.day !== before.day || after.month !== before.month || gapOf(after) !== gapOf(before) || after.walletIds[0] !== before.walletIds[0])) throw new Refused('A balance check found this. Explain it or accept it instead.');
      const gaps = await gapsOf(t, [before, after]);
      const book = await around(t, [before, after, ...gaps.values()]);
      const no = editRefusal(book, before, version, after);
      if (no) throw new Refused(no);
      saveEntries(t, book, [{ before, after }], gaps, today);
    });
  }

  /** The entries and everything recorded with them. */
  async function withGroups(ids: string[]): Promise<string[]> {
    const own = await Promise.all(ids.map((id) => getDoc(ref('entries', id))));
    const groups = [...new Set(own.map((s) => s.data()?.groupId).filter((g): g is string => Boolean(g)))];
    const rest = await Promise.all(groups.map((g) => getDocs(query(listRef(db, ledgerId, 'entries'), where('groupId', '==', g)))));
    return [...new Set([...ids, ...rest.flatMap((s) => s.docs.map((d) => d.id))])];
  }

  async function setStatus(ids: string[], status: Entry['status'], today: Day): Promise<void> {
    const all = await withGroups(ids);
    await save(db, async (t) => {
      const there = await read(t, 'entries', all);
      const list = [...there.values()].filter((e) => e.status !== status);
      if (list.some((e) => e.checkId)) throw new Refused('A balance check found this. Explain it or accept it instead.');
      if (!list.length) return;
      const gaps = await gapsOf(t, list);
      const book = await around(t, [...list, ...gaps.values()]);
      const moves = list.map((before) => ({ before, after: { ...before, status, version: before.version + 1 } }));
      for (const { before, after } of moves) {
        const no = editRefusal(book, before, before.version, after);
        if (no) throw new Refused(no);
      }
      saveEntries(t, book, moves, gaps, today);
    });
  }
  const deleteEntries = (ids: string[], today: Day) => setStatus(ids, 'deleted', today);
  const restoreEntries = (ids: string[], today: Day) => setStatus(ids, 'active', today);

  /** Stop asking about unexplained money. It stays in the history. */
  const acceptGap = (id: string, version: number, today: Day) => editEntry(id, version, { reason: 'accepted' }, today);

  /** A record that is not an entry or a wallet: saved whole, with what it was before. */
  function put<K extends 'baskets' | 'items' | 'changes' | 'categories'>(t: Transaction, kind: K, before: Records[K] | undefined, next: Records[K]) {
    const made = before && 'createdAt' in before ? { createdAt: before.createdAt, ...('createdBy' in before ? { createdBy: before.createdBy } : {}) } : {};
    const after = { ...next, ...made } as Records[K];
    const diff = before ? changed(before, after) : null;
    if (before && !diff) return;
    t.set(ref(kind, next.id), clean({ ...after, updatedAt: serverNow() }) as never);
    if (diff) past(t, `${kind}/${next.id}`, (next as { visibility?: string }).visibility === 'deleted' ? 'deleted' : 'edited', diff);
  }

  /** Why a basket cannot be saved as it is, given everything beside it. */
  function basketRefusal(basket: Basket, book: Book): string | null {
    if (!basket.name.trim()) return 'Give it a name.';
    if (basket.visibility === 'deleted') return null;
    for (const i of book.itemsIn.get(basket.id) ?? []) if (itemRefusal(basket, i.direction)) return `"${i.name}" does not fit in this kind of basket.`;
    const share = basket.savings?.share;
    if (share) {
      const all = book.baskets.filter((b) => b.visibility !== 'deleted' && b.savings?.share?.walletId === share.walletId).reduce((n, b) => n + b.savings!.share!.percent, 0);
      if (!(share.percent > 0) || all > 100) return 'The shares of this wallet come to more than 100 %.';
    }
    return basket.insideId ? insideRefusal(book, basket.id, basket.insideId) : null;
  }

  /** `seen` is what the phone has: it knows what is in the basket and beside it. */
  async function saveBasket(basket: Basket, seen: Book): Promise<void> {
    const book = bookOf({ ...seen, baskets: [...seen.baskets.filter((b) => b.id !== basket.id), basket] });
    const wrong = basketRefusal({ ...basket, insideId: null }, book);
    if (wrong) throw new Refused(wrong);
    const going = basket.visibility === 'deleted';
    const inner = going ? (seen.inside.get(basket.id) ?? []) : [];
    await save(db, async (t) => {
      const there = await read(t, 'baskets', [basket.id, basket.insideId, ...inner.map((b) => b.id)]);
      if (basket.insideId && !going) {
        const no = insideRefusal(bookOf({ ...book, baskets: [...book.baskets.filter((b) => b.id !== basket.insideId), ...(there.has(basket.insideId) ? [there.get(basket.insideId)!] : [])] }), basket.id, basket.insideId);
        if (no) throw new Refused(no);
      }
      put(t, 'baskets', there.get(basket.id), basket);
      // The baskets inside it stand alone again.
      for (const b of inner) if (there.get(b.id)?.insideId === basket.id) put(t, 'baskets', there.get(b.id), { ...there.get(b.id)!, insideId: null });
    });
  }

  async function saveItem(item: Item): Promise<void> {
    if (!item.name.trim()) throw new Refused('Give it a name.');
    await save(db, async (t) => {
      const [there, baskets] = await Promise.all([read(t, 'items', [item.id]), read(t, 'baskets', [item.basketId])]);
      const basket = baskets.get(item.basketId);
      if (!basket || (basket.visibility === 'deleted' && item.visibility !== 'deleted')) throw new Refused('That basket no longer exists.');
      const no = item.visibility === 'deleted' ? null : itemRefusal(basket, item.direction);
      if (no) throw new Refused(no);
      put(t, 'items', there.get(item.id), item);
    });
  }

  /**
   * Everything one action changes, in one save: lines and baskets with the
   * entries that go with them. `seen` is what the phone has.
   */
  async function commit(all: Together, seen: Book, today: Day): Promise<void> {
    const over = <T extends { id: string }>(list: T[], more: T[] = []) => [...list.filter((x) => !more.some((y) => y.id === x.id)), ...more];
    const after = bookOf({ ...seen, baskets: over(seen.baskets, all.baskets), items: over(seen.items, all.items), changes: over(seen.changes, all.changes) });
    for (const b of all.baskets ?? []) {
      const no = basketRefusal(b, after);
      if (no) throw new Refused(no);
    }
    for (const i of all.items ?? []) {
      if (!i.name.trim()) throw new Refused('Give it a name.');
      const b = after.basket.get(i.basketId);
      const no = i.visibility === 'deleted' ? null : !b || (b.visibility === 'deleted' && !all.baskets?.includes(b)) ? 'That basket no longer exists.' : itemRefusal(b, i.direction);
      if (no) throw new Refused(no);
    }
    const pick = (e: Entry, itemId: string | null, set: string[]) => {
      const i = itemId && !set.length ? after.item.get(itemId) : null;
      return i ? choosePeriods(after, i, e.day, e.month) : set;
    };
    const withPeriods = (e: Entry): Entry => settle({ ...e, forPeriods: pick(e, e.forItemId, e.forPeriods), sourcePeriods: e.type === 'in' || e.type === 'off_book' ? pick(e, e.sourceItemId, e.sourcePeriods) : e.sourcePeriods });

    await save(db, async (t) => {
      const wanted = all.entries ?? [];
      const [there, baskets, items, changes, categories, wallets] = await Promise.all([
        read(t, 'entries', wanted.map((m) => m.after.id)),
        read(t, 'baskets', (all.baskets ?? []).map((x) => x.id)),
        read(t, 'items', (all.items ?? []).map((x) => x.id)),
        read(t, 'changes', (all.changes ?? []).map((x) => x.id)),
        read(t, 'categories', (all.categories ?? []).map((x) => x.id)),
        read(t, 'wallets', (all.wallets ?? []).map((x) => x.id)),
      ]);
      // The same save sent twice.
      const fresh = wanted.filter((m) => !m.before);
      if (fresh.length && fresh.every((m) => there.has(m.after.id))) return;
      const moves = wanted.map((m) => {
        const now = there.get(m.after.id) ?? null;
        if (m.before ? !now : now) throw new Refused(m.before ? 'This is no longer there. Look again.' : 'Part of this is already saved. Look again.');
        if (now && m.before && now.version !== m.before.version) throw new Refused('Someone else changed this. Look again.');
        return { before: now, after: withPeriods({ ...m.after, version: now ? now.version + 1 : 1, createdBy: now?.createdBy ?? uid, createdAt: now?.createdAt ?? m.after.createdAt, updatedBy: uid }) };
      });
      if (moves.length) {
        const gaps = await gapsOf(t, moves.flatMap((m) => [...(m.before ? [m.before] : []), m.after]));
        const found = await around(t, [...moves.flatMap((m) => [...(m.before ? [m.before] : []), m.after]), ...gaps.values()]);
        const book = bookOf({ ...found, baskets: over(found.baskets, all.baskets), items: over(found.items, all.items), entries: [], changes: [] });
        for (const { before, after: e } of moves) {
          if (before?.checkId && (e.status === 'deleted' || gapOf(e) !== gapOf(before))) throw new Refused('A balance check found this. Explain it or accept it instead.');
          const no = before ? editRefusal(book, before, before.version, e) : refusal(book, e);
          if (no) throw new Refused(no);
        }
        saveEntries(t, book, moves, gaps, today);
      }
      for (const w of all.wallets ?? []) {
        const now = wallets.get(w.id);
        if (!now) throw new Refused('This wallet no longer exists.');
        const { balance: _b, lastEntryId: _l, createdAt: _c, updatedAt: _u, currency: _k, ...rest } = w;
        const diff = changed(now, { ...now, ...rest });
        if (!diff) continue;
        t.update(ref('wallets', w.id), { ...rest, updatedAt: serverNow() });
        past(t, `wallets/${w.id}`, w.visibility === 'deleted' ? 'deleted' : 'edited', diff);
      }
      for (const b of all.baskets ?? []) put(t, 'baskets', baskets.get(b.id), b);
      for (const i of all.items ?? []) put(t, 'items', items.get(i.id), i);
      for (const c of all.changes ?? []) put(t, 'changes', changes.get(c.id), c);
      for (const c of all.categories ?? []) put(t, 'categories', categories.get(c.id), c);
    });
  }

  /** What is different for one period. Its ID comes from the line and the period, so the same one made twice is one. */
  async function setChange(change: Change): Promise<void> {
    await save(db, async (t) => put(t, 'changes', (await read(t, 'changes', [change.id])).get(change.id), change));
  }

  async function undoChange(id: string): Promise<void> {
    await save(db, async (t) => {
      const there = (await read(t, 'changes', [id])).get(id);
      if (there) put(t, 'changes', there, { ...there, status: 'undone' });
    });
  }

  async function saveCategory(category: Category): Promise<void> {
    if (!category.name.trim()) throw new Refused('Give it a name.');
    await save(db, async (t) => put(t, 'categories', (await read(t, 'categories', [category.id])).get(category.id), category));
  }

  /** A wallet's own details. Its balance is never one of them: what it holds at the start is an 'opening' entry, saved with it. */
  async function saveWallet(wallet: Wallet, opening: Entry | null = null): Promise<void> {
    if (!wallet.name.trim()) throw new Refused('Give it a name.');
    await save(db, async (t) => {
      const before = (await read(t, 'wallets', [wallet.id])).get(wallet.id);
      if (before) {
        if (opening) throw new Refused('This wallet is already there. Change its opening entry instead.');
        if (before.currency !== wallet.currency && before.lastEntryId) throw new Refused('A wallet with entries keeps its currency.');
        const after = { ...wallet, balance: before.balance, lastEntryId: before.lastEntryId, createdAt: before.createdAt };
        const diff = changed(before, after);
        if (!diff) return;
        t.set(ref('wallets', wallet.id), clean({ ...after, updatedAt: serverNow() }));
        past(t, `wallets/${wallet.id}`, wallet.visibility === 'deleted' ? 'deleted' : 'edited', diff);
        return;
      }
      const fresh = { ...wallet, balance: 0, lastEntryId: null };
      const made = new Map([[wallet.id, fresh]]);
      if (opening) {
        const e = settle({ ...opening, version: 1, status: 'active', createdBy: uid });
        if (e.type !== 'adjustment' || e.reason !== 'opening' || e.walletIds[0] !== wallet.id) throw new Refused('That is not what this wallet started with.');
        if ((await read(t, 'entries', [e.id])).size) throw new Refused('Part of this is already saved. Look again.');
        const book = await around(t, [e]);
        const no = refusal({ ...book, wallet: new Map([[wallet.id, fresh]]) }, e);
        if (no) throw new Refused(no);
        saveEntries(t, book, [{ before: null, after: e }], new Map(), e.day, 'edited', made);
      }
      t.set(ref('wallets', wallet.id), clean({ ...made.get(wallet.id)!, updatedAt: serverNow() }));
    });
  }

  /**
   * A balance check. Each wallet that differs gets one unexplained entry,
   * and then shows what was counted. Many wallets take more than one save;
   * sent again after stopping half way, it carries on.
   */
  async function recordCheck(check: Check): Promise<void> {
    const differ = Object.entries(check.wallets).filter(([, w]) => round(w.held - w.dredda) !== 0);
    const gapId = (w: string) => `gap:${check.id}:${w}`;
    const size = LOOKS - 2;
    const parts = differ.length ? Array.from({ length: Math.ceil(differ.length / size) }, (_, n) => differ.slice(n * size, (n + 1) * size)) : [[]];
    for (const [n, part] of parts.entries()) {
      await save(db, async (t) => {
        const [done, made, same] = await Promise.all([read(t, 'checks', [check.id]), read(t, 'entries', part.map(([w]) => gapId(w))), n === 0 ? read(t, 'wallets', Object.keys(check.wallets)) : Promise.resolve(new Map<string, Wallet>())]);
        const entries = part.filter(([w]) => !made.has(gapId(w))).map(([w, x]) => makeEntry({ ...withGap({ walletIds: [w], fromWalletId: w } as Entry, x.held - x.dredda), id: gapId(w), type: 'adjustment', day: check.to, reason: 'unexplained', checkId: check.id, description: 'Found by a balance check' }, stamp()));
        const book = await around(t, entries);
        const wrong = (id: string, w: Wallet | undefined) => !w || round(w.balance - check.wallets[id].dredda) !== 0;
        const look = done.size ? [] : [...Object.keys(check.wallets)].filter((w) => wrong(w, same.get(w)));
        if (look.length || entries.some((e) => wrong(e.walletIds[0], book.wallet.get(e.walletIds[0])))) throw new Refused('Something was recorded while you were counting. Look again.');
        for (const e of entries) {
          const no = refusal(book, e);
          if (no) throw new Refused(no);
        }
        if (!done.size) t.set(ref('checks', check.id), clean(check));
        if (entries.length) saveEntries(t, book, entries.map((after) => ({ before: null, after })), new Map(), check.to);
      });
    }
  }

  /** Takes a check back: what it found and nobody explained goes, and those wallets show Dredda's own figure again. Entries recorded since stay. */
  async function undoCheck(checkId: string, seen: Book, today: Day): Promise<void> {
    const ids = seen.entries.filter((e) => e.checkId === checkId).map((e) => e.id);
    await save(db, async (t) => {
      const [check, there] = await Promise.all([read(t, 'checks', [checkId]), read(t, 'entries', ids)]);
      if (!check.size) throw new Refused('This check is no longer there.');
      const list = [...there.values()].filter((e) => e.status === 'active');
      if (list.length) {
        const book = await around(t, list);
        const moves = list.map((before) => ({ before, after: { ...before, status: 'deleted' as const, version: before.version + 1 } }));
        for (const m of moves) {
          const no = editRefusal(book, m.before, m.before.version, m.after);
          if (no) throw new Refused(no);
        }
        saveEntries(t, book, moves, new Map(), today);
      }
      t.update(ref('checks', checkId), { undoneAt: serverNow() });
    });
  }

  /** Fixes a month's figures. `seen` must be everything in the ledger. */
  async function closeMonth(month: Month, seen: Book, today: Day): Promise<void> {
    await save(db, async (t) => {
      const [wallets, months] = await Promise.all([read(t, 'wallets', seen.wallets.map((w) => w.id)), read(t, 'months', [month])]);
      // The balances as they are now: an entry this phone has not seen shows up as one that does not match.
      const book = bookOf({ ...seen, wallets: [...wallets.values()], months: [...seen.months.filter((m) => m.id !== month), ...months.values()] });
      const no = closeRefusal(book, month, today);
      if (no) throw new Refused(no);
      const before = months.get(month);
      t.set(ref('months', month), { id: month, snoozed: before?.snoozed ?? [], settled: before?.settled ?? [], reviewedAt: before?.reviewedAt ?? serverNow(), status: 'closed', ...monthEnd(book, month), closedAt: serverNow() });
    });
  }

  /** A month's own notes: what was put off, and whether it was looked over. */
  async function saveMonth(month: Month, patch: Partial<Pick<MonthRecord, 'snoozed' | 'reviewedAt' | 'settled'>>): Promise<void> {
    await save(db, async (t) => {
      const before = (await read(t, 'months', [month])).get(month);
      if (before) t.update(ref('months', month), patch);
      else t.set(ref('months', month), { id: month, status: 'open', wallets: null, baskets: null, snoozed: [], settled: [], reviewedAt: null, closedAt: null, ...patch });
    });
  }

  /** The rates of a day. Currencies already saved for it are kept unless given again. */
  async function saveRates(day: Day, rates: Record<string, number>, source: string): Promise<void> {
    await save(db, async (t) => {
      const before = (await read(t, 'rates', [day])).get(day);
      t.set(ref('rates', day), { id: day, rates: { ...before?.rates, ...rates }, source } satisfies Rates);
    });
  }

  /** The ledger's own settings. Owners only. */
  async function saveLedger(patch: Partial<Pick<Ledger, 'name' | 'timeZone' | 'cushion'>>): Promise<void> {
    await save(db, async (t) => {
      if (!(await t.get(ledgerRef(db, ledgerId))).exists()) throw new Refused('This ledger no longer exists.');
      t.update(ledgerRef(db, ledgerId), clean(patch));
    });
  }

  return { commit, saveLedger, recordEntries, editEntry, deleteEntries, restoreEntries, acceptGap, saveBasket, saveItem, setChange, undoChange, saveCategory, saveWallet, recordCheck, undoCheck, closeMonth, saveMonth, saveRates };
}

export type LedgerStore = ReturnType<typeof openStore>;
