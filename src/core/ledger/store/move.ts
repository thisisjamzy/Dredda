// Filling a whole ledger: the move from the old records, and a backup
// brought back. It is written as 'moving', which no screen opens, read back
// from the server and compared, and only then opened. Stopped half way, it
// is cleared and started again. Nothing outside the new ledger is touched.

import { getDocsFromServer, limit, query, Timestamp, runTransaction, setDoc, writeBatch, type Firestore } from 'firebase/firestore';
import type { LedgerRecords } from '../move/records';
import type { Ledger } from '../types';
import { Refused } from './errors';
import { ledgersOf } from './listen';
import { ledgerRef, listRef, personRef, recordRef, type Kind, type Records } from './paths';

const KINDS: Kind[] = ['wallets', 'categories', 'baskets', 'items', 'changes', 'checks', 'months', 'rates', 'entries', 'history'];
/** Firestore takes 500 at most. Some records are large, and a slow connection does better with less. */
const AT_ONCE = 250;

export type Filling = Omit<LedgerRecords, 'person'>;

const clean = (x: unknown): unknown => {
  if (x === undefined || x === null || typeof x !== 'object' || x instanceof Timestamp) return x;
  if (Array.isArray(x)) return x.map(clean);
  return Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).map(([k, v]) => [k, clean(v)]));
};
/** The same value whatever order its fields are in. */
const plain = (x: unknown): string => {
  if (x instanceof Timestamp) return `t${x.seconds}.${Math.floor(x.nanoseconds / 1000)}`;
  if (Array.isArray(x)) return `[${x.map(plain).join()}]`;
  if (x && typeof x === 'object') return `{${Object.entries(x).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}:${plain(v)}`).join()}}`;
  return JSON.stringify(x) ?? '';
};

/** Takes away what an attempt left behind. A ledger that opened is never touched: only ones still moving, made by this person. */
export async function clearMoving(db: Firestore, uid: string, onProgress?: (done: number) => void): Promise<number> {
  let gone = 0;
  for (const l of await ledgersOf(db, uid)) {
    if (l.status !== 'moving' || l.createdBy !== uid) continue;
    for (const kind of KINDS) {
      for (;;) {
        const some = await getDocsFromServer(query(listRef(db, l.id, kind), limit(AT_ONCE)));
        if (some.empty) break;
        const batch = writeBatch(db);
        for (const d of some.docs) batch.delete(d.ref);
        await batch.commit();
        gone += some.size;
        onProgress?.(gone);
      }
    }
  }
  return gone;
}

/** Writes every record of a new ledger, as 'moving'. */
export async function writeMoving(db: Firestore, r: Filling, onProgress: (done: number, total: number) => void): Promise<void> {
  const { ledger } = r;
  if (ledger.status !== 'moving' || !ledger.batchId) throw new Error('A ledger is filled before it opens.');
  const all = KINDS.flatMap((kind) => (r[kind] as { id: string }[]).map((x) => ({ kind, x })));
  // A new ID each time, and the rules never let an open ledger go back to 'moving'.
  await setDoc(ledgerRef(db, ledger.id), clean(ledger) as Ledger);
  for (let n = 0; n < all.length; n += AT_ONCE) {
    const batch = writeBatch(db);
    for (const { kind, x } of all.slice(n, n + AT_ONCE)) batch.set(recordRef(db, ledger.id, kind, x.id), clean(x) as Records[typeof kind]);
    await batch.commit();
    onProgress(Math.min(all.length, n + AT_ONCE), all.length);
  }
}

/** What the server now holds. Never what this phone thinks it sent. */
export async function readMoving(db: Firestore, ledger: Ledger): Promise<Filling> {
  const lists = await Promise.all(KINDS.map(async (kind) => [kind, (await getDocsFromServer(listRef(db, ledger.id, kind))).docs.map((d) => ({ ...d.data(), id: d.id }))] as const));
  return { ledger, ...(Object.fromEntries(lists) as Omit<Filling, 'ledger'>) };
}

/** Records that did not arrive as they were sent, by kind and ID. Empty: every one is the same. */
export function notTheSame(sent: Filling, held: Filling): string[] {
  const out: string[] = [];
  for (const kind of KINDS) {
    const there = new Map((held[kind] as { id: string }[]).map((x) => [x.id, x]));
    for (const x of sent[kind] as { id: string }[]) {
      if (plain(there.get(x.id)) !== plain(x)) out.push(`${kind}/${x.id}`);
      there.delete(x.id);
    }
    for (const id of there.keys()) out.push(`${kind}/${id}`);
  }
  return out;
}

/** Opens it, for this person, in one step. `from`: the ledger they had open when this began, so a second phone cannot open two. */
export async function openMoved(db: Firestore, uid: string, ledgerId: string, from: string | null): Promise<void> {
  await runTransaction(db, async (t) => {
    const [person, ledger] = await Promise.all([t.get(personRef(db, uid)), t.get(ledgerRef(db, ledgerId))]);
    if (((person.data()?.ledgerId as string | undefined) ?? null) !== from) throw new Refused('Your records were opened on another device while this was running. Nothing was changed here. Open Dredda again.');
    if (ledger.data()?.status !== 'moving') throw new Refused('This move was started again on another device.');
    t.update(ledgerRef(db, ledgerId), { status: 'active', batchId: null });
    t.update(personRef(db, uid), { ledgerId });
  });
}

