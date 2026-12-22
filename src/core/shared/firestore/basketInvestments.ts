// Investment baskets (James, 22 December 2026; Dredda's own, not in Dreda).
// A basket marked as one plans like any other, and every expense recorded
// in it is an ordinary expense that is also money put into an investment.
// The transaction holds both: its basket item, and the investment it went
// into. So its amount, day and wallet have one home, and the income that
// paid for it is found the way it is for any expense (incomeLedger.ts).
//
// Each item has one investment: the first expense makes it, the next ones
// add to it. Once it is closed, the next expense starts another. Taking
// the last money back out removes it again, unless somebody has filled it
// in (who runs it, notes, returns): then it stays and waits.

import { deleteField, getDoc, getDocs, query, runTransaction, serverTimestamp, Timestamp, updateDoc, where, type Transaction } from 'firebase/firestore';
import { getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';
import { bucketLineItemRef, bucketRef, investmentRef, transactionRef, transactionsRef } from './refs';
import type { BucketItemLink, FirestoreInvestment, FirestoreTransaction, InvestmentPart } from './types';

type Saved = Pick<FirestoreTransaction, 'bucketItem' | 'linkedInvestmentId' | 'investmentPart'>;
export interface Going {
  link: BucketItemLink | null;
  type: string;
  direction: 'Inflow' | 'Outflow';
  date: Date;
  /** A debt's own entry is never an investment. */
  debt: boolean;
}
export interface Followed {
  /** What the transaction points at now; undefined when nothing changes. */
  investment: { id: string; part: InvestmentPart; due: null } | null | undefined;
  /** Makes or updates the investment. Call it with the other writes. */
  write: () => void;
}

const NOTHING: Followed = { investment: undefined, write: () => {} };
const same = (a: BucketItemLink | null | undefined, b: BucketItemLink | null | undefined) => (a?.itemId ?? null) === (b?.itemId ?? null) && (a?.bucketId ?? null) === (b?.bucketId ?? null);

/**
 * Which investment an entry belongs to after a save. It only reads, so it
 * comes before the transaction's writes. `before` is the entry as saved,
 * null for a new one. `again` also takes in an entry already in the basket.
 */
export async function followBasketInvestment(tx: Transaction, uid: string, before: Saved | null, going: Going, currency: string, again = false): Promise<Followed> {
  const spends = going.type === 'Expense' && going.direction === 'Outflow' && !going.debt;
  const moved = !before || !same(before.bucketItem, going.link);
  if (!moved && spends && !again) return NOTHING;

  let kept = before?.linkedInvestmentId ?? null;
  // It came from the item it was on, so it leaves with it. Money put in from the investment's own page stays.
  if (kept && before?.bucketItem && before.investmentPart === 'put_in' && (moved || !spends)) {
    const [old, item] = await Promise.all([tx.get(investmentRef(uid, kept)), tx.get(bucketLineItemRef(uid, before.bucketItem.bucketId, before.bucketItem.itemId))]);
    if (same(old.data()?.basketItem, before.bucketItem) || item.data()?.investmentId === kept) kept = null;
  }
  const left: Followed = before?.linkedInvestmentId && !kept ? { investment: null, write: () => {} } : NOTHING;
  if (kept || !spends || !going.link) return left;

  const itemRef = bucketLineItemRef(uid, going.link.bucketId, going.link.itemId);
  const [basket, item] = await Promise.all([tx.get(bucketRef(uid, going.link.bucketId)), tx.get(itemRef)]);
  if (!basket.data()?.investment || !item.exists()) return left;
  const has = item.data().investmentId ?? null;
  const current = has ? (await tx.get(investmentRef(uid, has))).data() : undefined;
  const start = Timestamp.fromDate(going.date);
  if (has && current && !current.closed)
    return {
      investment: { id: has, part: 'put_in', due: null },
      write: () => {
        if (!current.opening && going.date < current.startDate.toDate()) tx.update(investmentRef(uid, has), { startDate: start, updatedAt: serverTimestamp() });
      },
    };
  const id = crypto.randomUUID();
  return {
    investment: { id, part: 'put_in', due: null },
    write: () => {
      tx.set(investmentRef(uid, id), {
        name: item.data()!.name,
        runBy: '',
        notes: '',
        currency,
        startDate: start,
        endDate: null,
        capitalBackOn: null,
        opening: null,
        plan: null,
        missed: [],
        settled: [],
        closed: null,
        basketItem: { bucketId: going.link!.bucketId, itemId: going.link!.itemId },
        createdAt: serverTimestamp() as Timestamp,
        updatedAt: serverTimestamp() as Timestamp,
      });
      tx.update(itemRef, { investmentId: id, updatedAt: serverTimestamp() });
    },
  };
}

/** The transaction's own fields, for an update. */
export const investmentFields = (f: Followed) =>
  f.investment === undefined ? {} : { linkedInvestmentId: f.investment?.id ?? null, investmentPart: f.investment?.part ?? null, investmentDue: null };

/** Nobody has filled it in: it says no more than its expenses do. */
const untouched = (i: Omit<FirestoreInvestment, 'id'>) => !i.plan && !i.opening && !i.closed && !i.runBy && !i.notes && !i.endDate && !i.capitalBackOn;

/** After an entry left an investment, or changed its day: an empty one goes, and it starts on the day of its first money. */
export async function settleBasketInvestment(uid: string, id: string | null | undefined): Promise<void> {
  if (!id) return;
  const ref = investmentRef(uid, id);
  const investment = (await getDoc(ref)).data();
  if (!investment?.basketItem) return;
  const entries = (await getDocs(query(transactionsRef(uid), where('linkedInvestmentId', '==', id)))).docs.map((d) => d.data());
  if (!entries.length) {
    if (!untouched(investment)) return;
    const itemRef = bucketLineItemRef(uid, investment.basketItem.bucketId, investment.basketItem.itemId);
    await runTransaction(getFirebaseFirestore(), async (tx) => {
      const [now, item] = await Promise.all([tx.get(ref), tx.get(itemRef)]);
      if (!now.exists() || !untouched(now.data())) return;
      tx.delete(ref);
      if (item.data()?.investmentId === id) tx.update(itemRef, { investmentId: deleteField(), updatedAt: serverTimestamp() });
    });
    return;
  }
  const first = entries.filter((e) => e.investmentPart === 'put_in').sort((a, b) => a.date.toMillis() - b.date.toMillis())[0];
  if (first && !investment.opening && first.date.toDate().toDateString() !== investment.startDate.toDate().toDateString()) await updateDoc(ref, { startDate: first.date, updatedAt: serverTimestamp() });
}

/** The expenses a basket already held when it became an investment basket. Safe to run again: it skips the ones it has done. */
export async function bringInPastExpenses(uid: string, bucketId: string, currency: string): Promise<number> {
  const past = (await getDocs(query(transactionsRef(uid), where('bucketItem.bucketId', '==', bucketId)))).docs.sort((a, b) => a.data().date.toMillis() - b.data().date.toMillis());
  let done = 0;
  for (const p of past) {
    const ref = transactionRef(uid, p.id);
    done += await runTransaction(getFirebaseFirestore(), async (tx) => {
      const t = (await tx.get(ref)).data();
      if (!t || t.excluded || t.linkedInvestmentId || t.bucketItem?.bucketId !== bucketId) return 0;
      const followed = await followBasketInvestment(tx, uid, t, { link: t.bucketItem, type: t.type, direction: t.direction, date: t.date.toDate(), debt: Boolean(t.isDebtRepayment || t.linkedDebtId) }, currency, true);
      if (!followed.investment) return 0;
      followed.write();
      tx.update(ref, { ...investmentFields(followed), updatedAt: serverTimestamp() } as never);
      return 1;
    });
  }
  return done;
}
