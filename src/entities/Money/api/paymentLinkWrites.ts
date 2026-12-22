// Linking a payment already recorded to the plan it paid for, and to the
// income that plan is paid from (James, 22 December 2026). Only what it is
// linked to changes: its amount, day and wallet stay, so no balance or
// monthly total moves. A payment that "follows the plan" stores no income of
// its own, exactly like one recorded from the item, so a plan split between
// two incomes is shared between them too. Undo puts every field back as it
// was, the ones that were missing included.

import { deleteField, getDoc, getDocs, query, runTransaction, where } from 'firebase/firestore';
import { getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';
import { storedLink, syncLinkedItemPayment } from '@/src/core/shared/firestore/aggregation';
import { followBasketInvestment, investmentFields, settleBasketInvestment } from '@/src/core/shared/firestore/basketInvestments';
import { bucketLineItemRef, debtRef, repaymentsRef, transactionRef } from '@/src/core/shared/firestore/refs';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import type { FirestoreScheduledRepayment, FirestoreTransaction } from '@/src/core/shared/firestore/types';

type Undo = (uid: string) => Promise<void>;
type Item = { bucketId: string; itemId: string };

export interface PaymentTarget {
  item: Item | null;
  /** 'plan': whatever its item is planned from. An income's id, or null for none of them. */
  income: 'plan' | string | null;
}

/** The three fields a link is made of; undefined is a field that is not there. */
type Fields = Pick<FirestoreTransaction, 'bucketItem' | 'fundingLineId' | 'fundingSource'>;

const same = (a: Item | null | undefined, b: Item | null | undefined) => (a?.itemId ?? null) === (b?.itemId ?? null) && (a?.bucketId ?? null) === (b?.bucketId ?? null);

async function setFields(uid: string, id: string, next: Fields, currency: string): Promise<{ before: Fields; payment: FirestoreTransaction }> {
  const ref = transactionRef(uid, id);
  const { before, payment } = await runTransaction(getFirebaseFirestore(), async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data) throw new Error('This payment is not there any more.');
    if (data.excluded) throw new Error('This payment is left out of your figures, so it cannot be linked.');
    if (next.bucketItem && !(await tx.get(bucketLineItemRef(uid, next.bucketItem.bucketId, next.bucketItem.itemId))).exists()) throw new Error('That item is not there any more.');
    const invested = await followBasketInvestment(tx, uid, data, { link: next.bucketItem ?? null, type: data.type, direction: data.direction, date: data.date.toDate(), debt: Boolean(data.isDebtRepayment || data.linkedDebtId) }, currency);
    invested.write();
    const or = <T>(v: T | undefined) => (v === undefined ? deleteField() : v);
    tx.update(ref, { bucketItem: or(next.bucketItem), fundingLineId: or(next.fundingLineId), fundingSource: or(next.fundingSource), ...investmentFields(invested) } as never);
    return { before: { bucketItem: data.bucketItem, fundingLineId: data.fundingLineId, fundingSource: data.fundingSource }, payment: { ...data, id } as FirestoreTransaction };
  });
  if (!same(before.bucketItem, next.bucketItem)) {
    if (before.bucketItem) await syncLinkedItemPayment(uid, storedLink(before.bucketItem)!, id, 'expense', null);
    if (next.bucketItem) await syncLinkedItemPayment(uid, next.bucketItem, id, 'expense', { amount: payment.amount, date: payment.date.toDate() });
  }
  await settleBasketInvestment(uid, payment.linkedInvestmentId);
  return { before, payment };
}

/** Ticks a planned repayment off its debt once its line is paid, or opens it again when its payment left. */
async function followSchedule(uid: string, payment: FirestoreTransaction, from: Item | null, to: Item | null): Promise<Undo | null> {
  const debtId = payment.linkedDebtId;
  if (!debtId || !payment.isDebtRepayment) return null;
  const line = to ? (await getDoc(bucketLineItemRef(uid, to.bucketId, to.itemId))).data() : undefined;
  const repaymentId = (await getDocs(query(repaymentsRef(uid, debtId), where('transactionId', '==', payment.id)))).docs[0]?.id;
  if (!repaymentId) return null;
  const change = async (u: string, edit: (s: FirestoreScheduledRepayment) => FirestoreScheduledRepayment) => {
    const changed: FirestoreScheduledRepayment[] = [];
    await runTransaction(getFirebaseFirestore(), async (tx) => {
      changed.length = 0;
      const list = (await tx.get(debtRef(u, debtId))).data()?.paymentPlan.scheduled;
      if (!list) return;
      const next = list.map((s) => {
        const e = edit(s);
        if (e !== s) changed.push(s);
        return e;
      });
      if (changed.length) tx.update(debtRef(u, debtId), { 'paymentPlan.scheduled': next } as never);
    });
    return changed;
  };
  const paid = line?.debtId === debtId && (line.actualAmount ?? 0) >= line.amount - 0.5;
  const before = await change(uid, (s) => {
    if (paid && s.id === line.scheduledRepaymentId && !s.repaymentId) return { ...s, repaymentId, amount: line.actualAmount ?? payment.amount, amountMode: 'set' };
    if (from && !same(from, to) && s.itemId === from.itemId && s.repaymentId === repaymentId) return { ...s, repaymentId: null };
    return s;
  });
  if (!before.length) return null;
  return async (u) => {
    await change(u, (s) => before.find((b) => b.id === s.id) ?? s);
  };
}

/** Links one payment to a planned item, an income, or neither. */
export async function linkPayment(uid: string, id: string, to: PaymentTarget, ctx: Pick<CurrencyContext, 'base'>): Promise<Undo> {
  const next: Fields = {
    bucketItem: to.item ? { bucketId: to.item.bucketId, itemId: to.item.itemId } : null,
    // "Not from an income" on an item has no source: Dreda's own null always has one, and
    // on an item planned from a loan it says nothing (incomeLedger.ts).
    ...(to.income === 'plan' ? {} : { fundingLineId: to.income, fundingSource: to.income === null && to.item ? null : ('user' as const) }),
  };
  const { before, payment } = await setFields(uid, id, next, ctx.base);
  const schedule = await followSchedule(uid, payment, before.bucketItem ?? null, to.item);
  return async (u) => {
    await schedule?.(u);
    await setFields(u, id, before, ctx.base);
  };
}

/** Links several payments, each to the item confirmed for it. If one fails, the ones before it are taken back. */
export async function linkPayments(uid: string, list: { id: string; item: Item }[], ctx: Pick<CurrencyContext, 'base'>): Promise<Undo> {
  const undos: Undo[] = [];
  const back: Undo = async (u) => {
    for (const undo of [...undos].reverse()) await undo(u);
  };
  try {
    for (const l of list) undos.push(await linkPayment(uid, l.id, { item: l.item, income: 'plan' }, ctx));
  } catch (caught) {
    await back(uid);
    throw caught;
  }
  return back;
}
