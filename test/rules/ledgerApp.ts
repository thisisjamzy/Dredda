// The app without its screens: one signed-in person, their ledger open the
// way LedgerProvider opens it, and a page's figures worked out the way the
// pages do. For the tests that run on the Firestore emulator.
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, setDoc } from 'firebase/firestore';
import { bookOf, dayFromDate, wrongBalances } from '../../src/core/ledger';
import { openLedger, setOpenLedger } from '../../src/core/ledger/client/current';
import { listenLedger, openStore } from '../../src/core/ledger/store';
import { pageRecords } from '../../src/core/ledger/view/records';
import { getFirebaseFirestore } from '../../src/core/shared/config/firebaseClient';
import { countsInFigures } from '../../src/core/shared/firestore/types';
import { monthBudgetFrom } from '../../src/core/shared/hooks/useMonthBudget';
import { ensureUserDoc } from '../../src/entities/Session/api/ensureUserDoc';

export const HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
export const UID = 'alice';
export const CTX = { base: 'XAF', display: 'XAF', rates: { XAF: 1, EUR: 655.957 } };
let project = '';

/** Once for a test file. */
export function start(name: string): void {
  project = `demo-dredda-${name}`;
  initializeApp({ projectId: project, apiKey: 'test' });
  const [host, port] = HOST.split(':');
  connectFirestoreEmulator(getFirebaseFirestore(), host, Number(port), { mockUserToken: { user_id: UID, sub: UID } });
}

/** A document written as the server would, past the rules: old records to move. */
export async function seed(path: string, fields: Record<string, unknown>): Promise<void> {
  const res = await fetch(`http://${HOST}/v1/projects/${project}/databases/(default)/documents/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined).map(([k, v]) => [k, wire(v)])) }) });
  assert.ok(res.ok, `seed ${path}: ${res.status} ${await res.text()}`);
}
function wire(v: unknown): unknown {
  if (v === null) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(wire) } };
  if (typeof (v as { toDate?: unknown }).toDate === 'function') return { timestampValue: (v as { toDate(): Date }).toDate().toISOString() };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v as object).filter(([, x]) => x !== undefined).map(([k, x]) => [k, wire(x)])) } };
}

let stop: (() => void) | null = null;
export function close(): void {
  stop?.();
  stop = null;
  setOpenLedger(null);
}

export async function wipe(): Promise<void> {
  close();
  await fetch(`http://${HOST}/emulator/v1/projects/${project}/databases/(default)/documents`, { method: 'DELETE' });
}

/** A new person, just signed up, with their ledger open. */
export async function newPerson(): Promise<void> {
  await wipe();
  await ensureUserDoc({ uid: UID, email: 'alice@dredda.test', displayName: 'Alice' } as User);
  await open();
}

/** Someone from before the ledger: an account, and no ledger. */
export async function olderPerson(): Promise<void> {
  await wipe();
  await setDoc(doc(getFirebaseFirestore(), 'users', UID), { name: 'Alice', email: 'alice@dredda.test', archived: false });
}

export const ledgerId = async () => ((await getDoc(doc(getFirebaseFirestore(), 'users', UID))).data()?.ledgerId as string | undefined) ?? null;

export async function open(): Promise<void> {
  close();
  const id = await ledgerId();
  assert.ok(id, 'no ledger to open');
  const db = getFirebaseFirestore();
  const store = openStore({ db, ledgerId: id, uid: UID });
  await new Promise<void>((ready, fail) => {
    stop = listenLedger(db, id, (now) => {
      setOpenLedger({ store, book: bookOf(now), uid: UID, ledger: now.ledger, categories: now.categories, records: pageRecords(now, { uid: UID, today: dayFromDate(new Date()) }), db });
      ready();
    }, fail);
  });
}

export const book = () => openLedger().book;
export const pages = () => openLedger().records;
/** What a wallet holds, and that it is what its entries add up to. */
export function held(walletId: string): number {
  assert.deepEqual(wrongBalances(book()), []);
  return book().wallet.get(walletId)!.balance;
}

/** One month as the Budget page shows it. */
export function month(key: string) {
  const r = pages();
  const counted = r.transactions.filter(countsInFigures);
  const budget = monthBudgetFrom({
    month: key,
    buckets: r.buckets,
    itemsByBucket: r.itemsByBucket,
    transactions: counted.filter((t) => t.month === key),
    transfers: r.transfers.filter((t) => dayFromDate(t.date.toDate()).startsWith(key)),
    linkedEver: counted.filter((t) => t.bucketItem),
    allocations: r.allocations.filter((a) => a.months?.includes(key)),
    justifications: r.justifications.filter((j) => j.month === key),
    accounts: r.accounts,
    categories: r.categories,
    incomeLines: r.incomeLines,
    investments: r.investments,
    invested: counted.filter((t) => t.linkedInvestmentId),
    ctx: CTX,
  });
  return { budget, line: (name: string) => budget.items.find((i) => i.name === name) ?? null };
}
