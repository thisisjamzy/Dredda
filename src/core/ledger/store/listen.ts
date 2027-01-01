// Keeps one open ledger up to date on the phone, with as few reads as it
// can: Firebase's free plan counts them for every account together. Use it
// once, in LedgerProvider. A second listener on entries pays twice.

import { documentId, getCountFromServer, getDocs, getDocsFromCache, onSnapshot, query, Timestamp, where, type Firestore } from 'firebase/firestore';
import type { LedgerData } from '../book';
import { rateOnFrom } from '../rates';
import type { Category, Check, Entry, History, Ledger, Rates } from '../types';
import { ledgerRef, ledgersRef, listRef, personRef, type Kind, type Records } from './paths';

export interface LedgerNow extends LedgerData {
  ledger: Ledger;
  categories: Category[];
  rates: Rates[];
}

/** Looks a little further back than the newest entry kept, in case two saves reached the server close together. */
const BACK_MS = 10 * 60_000;

/** What to do with the entries kept on the phone, given how many there really are. null: the count could not be read, such as with no connection. */
export function entriesPlan(kept: { updatedAt: Timestamp | null }[], onServer: number | null): { all: boolean; after: Timestamp | null } {
  const newest = kept.reduce<Timestamp | null>((at, e) => (e.updatedAt && (!at || e.updatedAt.toMillis() > at.toMillis()) ? e.updatedAt : at), null);
  if (!newest || (onServer != null && onServer !== kept.length)) return { all: true, after: null };
  return { all: false, after: Timestamp.fromMillis(newest.toMillis() - BACK_MS) };
}

/** Calls `onData` with the whole ledger each time anything in it changes, once everything has arrived. Returns how to stop. */
export function listenLedger(db: Firestore, ledgerId: string, onData: (data: LedgerNow) => void, onError: (e: Error) => void): () => void {
  let stopped = false;
  const stops: (() => void)[] = [];
  const has: { ledger?: Ledger; entries?: Map<string, Entry>; rates?: Rates[] } & Partial<{ [K in 'wallets' | 'baskets' | 'items' | 'changes' | 'categories' | 'months']: Records[K][] }> = {};
  let waiting = false;

  const fail = (e: Error) => {
    if (!stopped) onError(e);
  };
  // One save changes several lists. They are shown together.
  const tell = () => {
    if (waiting || stopped) return;
    waiting = true;
    queueMicrotask(() => {
      waiting = false;
      const { ledger, entries, rates, wallets, baskets, items, changes, categories, months } = has;
      if (stopped || !ledger || !entries || !rates || !wallets || !baskets || !items || !changes || !categories || !months) return;
      onData({ ledger, entries: [...entries.values()], wallets, baskets, items, changes, categories, months, rates, rateOn: rateOnFrom(rates) });
    });
  };
  const withId = <K extends Kind>(d: { id: string; data: () => Records[K] }) => ({ ...d.data(), id: d.id });

  stops.push(
    onSnapshot(ledgerRef(db, ledgerId), (s) => {
      if (!s.exists()) return fail(new Error('This ledger is not there, or you cannot open it.'));
      has.ledger = { ...s.data(), id: s.id };
      tell();
    }, fail),
  );
  for (const kind of ['wallets', 'baskets', 'items', 'changes', 'categories', 'months'] as const)
    stops.push(
      onSnapshot(listRef(db, ledgerId, kind), (s) => {
        (has as Record<string, unknown>)[kind] = s.docs.map((d) => withId(d as never));
        tell();
      }, fail),
    );

  const entriesRef = listRef(db, ledgerId, 'entries');
  async function entries() {
    const [kept, onServer] = await Promise.all([getDocsFromCache(entriesRef).then((s) => s.docs.map((d) => withId<'entries'>(d)), () => []), getCountFromServer(entriesRef).then((s) => s.data().count, () => null)]);
    if (stopped) return;
    const plan = entriesPlan(kept, onServer);
    const list = new Map(plan.all ? [] : kept.map((e) => [e.id, e]));
    if (!plan.all) {
      has.entries = list;
      tell();
    }
    stops.push(
      onSnapshot(plan.after ? query(entriesRef, where('updatedAt', '>', plan.after)) : entriesRef, (s) => {
        // An entry is never removed, so nothing that leaves the query leaves the list.
        for (const c of s.docChanges()) if (c.type !== 'removed') list.set(c.doc.id, withId<'entries'>(c.doc));
        // With nothing kept, wait for the server: an empty cache is not an empty ledger.
        if (plan.all && s.metadata.fromCache && s.empty) return;
        has.entries = list;
        tell();
      }, fail),
    );
  }
  async function rates() {
    // A day's rates do not change once the day is over, so only newer ones are read.
    const ref = listRef(db, ledgerId, 'rates');
    const kept = await getDocsFromCache(ref).then((s) => s.docs.map((d) => withId<'rates'>(d)), () => []);
    const last = kept.map((r) => r.id).sort().at(-1);
    const newer = await getDocs(last ? query(ref, where(documentId(), '>=', last)) : ref).then((s) => s.docs.map((d) => withId<'rates'>(d)), () => []);
    has.rates = [...new Map([...kept, ...newer].map((r) => [r.id, r])).values()];
    tell();
  }
  entries().catch(fail);
  rates().catch(fail);

  return () => {
    stopped = true;
    for (const stop of stops) stop();
  };
}

/** Which ledger opens for someone. null: their records have not moved yet. */
export const listenLedgerId = (db: Firestore, uid: string, onId: (id: string | null) => void, onError: (e: Error) => void) => onSnapshot(personRef(db, uid), (s) => onId((s.data()?.ledgerId as string | undefined) ?? null), onError);

/** Every ledger someone is in. */
export const ledgersOf = async (db: Firestore, uid: string): Promise<Ledger[]> => (await getDocs(query(ledgersRef(db), where('memberIds', 'array-contains', uid)))).docs.map((d) => ({ ...d.data(), id: d.id }));

/** Read only when a page asks: most days nobody looks. */
export const historyOf = async (db: Firestore, ledgerId: string, recordId: string): Promise<History[]> =>
  (await getDocs(query(listRef(db, ledgerId, 'history'), where('recordId', '==', recordId)))).docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => b.at.toMillis() - a.at.toMillis());
export const checksOf = async (db: Firestore, ledgerId: string): Promise<Check[]> => (await getDocs(listRef(db, ledgerId, 'checks'))).docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => b.at.toMillis() - a.at.toMillis());
