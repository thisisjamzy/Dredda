'use client';

// Creating, editing, blocking and deleting a wallet, on Dreda's data:
// - create is Dreda's (logic/wallets/useLogic.ts handleCreateWallet), with
//   Dredda's `use` and `cardTone` added;
// - edit goes through Dreda's walletEditPatch, which refuses any change to
//   the starting or running balance;
// - blocking is Dreda's notSpendable: the money stops counting as
//   spendable but can still be moved out (frozen would stop moves too);
// - delete is Dreda's archive (logic/walletEdit confirmArchive): the
//   balance moves to another wallet first, and this month's payments from
//   the wallet move with it, so it can be undone.

import { updateDoc } from 'firebase/firestore';
import { accountRef, bucketLineItemRef } from '@/src/core/shared/firestore/refs';
import { createTransactionWithAggregation, createTransferWithAggregation, deleteTransactionWithAggregation, deleteTransferWithAggregation } from '@/src/core/shared/firestore/aggregation';
import { walletEditPatch } from '@/src/core/shared/firestore/walletWrites';
import { setDocWithRef } from '@/src/core/shared/refs/registry';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import type { WalletTone } from '../model/home';

export interface NewWallet {
  name: string;
  shortName: string;
  /** Given by the form, so the card's wallet number is the one it keeps. */
  id?: string;
  type: string;
  startingBalance: number;
  use: string | null;
  tone: WalletTone;
  /** A colour of their own, kept over the tone. */
  colour?: string | null;
  blocked: boolean;
  currency: string;
}

export async function createWallet(uid: string, input: NewWallet): Promise<string> {
  // The id the form already showed the wallet number for, else a new one.
  const id = input.id ?? crypto.randomUUID();
  const name = input.name.trim();
  await setDocWithRef(uid, 'wallet', accountRef(uid, id), {
    name,
    shortName: input.shortName.trim().slice(0, 5) || name.slice(0, 5),
    type: input.type,
    currency: input.currency,
    startingBalance: input.startingBalance,
    currentBalance: input.startingBalance,
    notes: '',
    archived: false,
    notSpendable: input.blocked,
    frozen: false,
    use: input.use,
    cardTone: input.colour ?? input.tone,
  });
  return id;
}

export interface WalletChanges {
  name: string;
  shortName: string;
  type: string;
  use: string | null;
  tone: WalletTone;
  colour?: string | null;
  blocked: boolean;
}

export async function editWallet(uid: string, walletId: string, changes: WalletChanges): Promise<void> {
  const name = changes.name.trim();
  const patch = walletEditPatch({
    name,
    shortName: changes.shortName.trim().slice(0, 5) || name.slice(0, 5),
    type: changes.type,
    notSpendable: changes.blocked,
    ...(changes.blocked ? {} : { frozen: false }),
  });
  await updateDoc(accountRef(uid, walletId), { ...patch, use: changes.use, cardTone: changes.colour ?? changes.tone });
}

/** Block (count as savings) or unblock. Unblocking also lifts Dreda's freeze. */
export async function setBlocked(uid: string, walletId: string, blocked: boolean): Promise<void> {
  await updateDoc(accountRef(uid, walletId), walletEditPatch(blocked ? { notSpendable: true } : { notSpendable: false, frozen: false }));
}

export interface DeletePlan {
  walletId: string;
  walletName: string;
  /** In the wallet's own currency. */
  balance: number;
  /** Where the balance and the payments go. */
  toWalletId: string | null;
  /** The balance was already spent or lost: record it as an expense instead of moving it. */
  recordAsExpense: boolean;
  /** Basket items (bucketId, itemId) whose payments come from this wallet. */
  payments: { bucketId: string; itemId: string }[];
}

export interface DeleteDone {
  walletId: string;
  transferId: string | null;
  expenseId: string | null;
  moved: { bucketId: string; itemId: string }[];
  wasLocked: number;
  wasFrozen: boolean;
}

export async function deleteWallet(uid: string, plan: DeletePlan, ctx: CurrencyContext, was: { lockedAmount: number; frozen: boolean }): Promise<DeleteDone> {
  const done: DeleteDone = { walletId: plan.walletId, transferId: null, expenseId: null, moved: [], wasLocked: was.lockedAmount, wasFrozen: was.frozen };
  // Whatever is locked or frozen would stop the last of the balance leaving.
  if (plan.balance > 0 && (was.lockedAmount > 0 || was.frozen)) await updateDoc(accountRef(uid, plan.walletId), { lockedAmount: 0, frozen: false });
  if (plan.balance > 0 && plan.recordAsExpense) {
    const id = crypto.randomUUID();
    await createTransactionWithAggregation(
      { id, date: new Date(), type: 'Expense', description: `Closing ${plan.walletName}`, accountId: plan.walletId, categoryId: null, amount: plan.balance, direction: 'Outflow', createdBy: uid },
      ctx,
    );
    done.expenseId = id;
  } else if (plan.balance > 0 && plan.toWalletId) {
    const id = crypto.randomUUID();
    await createTransferWithAggregation({
      id,
      date: new Date(),
      description: `Deleting ${plan.walletName}`,
      fromAccountId: plan.walletId,
      toAccountId: plan.toWalletId,
      amount: plan.balance,
      charges: 0,
      kind: 'Wallet to wallet',
      createdBy: uid,
    });
    done.transferId = id;
  }
  if (plan.toWalletId) {
    for (const p of plan.payments) {
      await updateDoc(bucketLineItemRef(uid, p.bucketId, p.itemId), { accountId: plan.toWalletId });
      done.moved.push(p);
    }
  }
  await updateDoc(accountRef(uid, plan.walletId), { archived: true });
  return done;
}

/** Undo a delete: the wallet comes back with its money and its payments. */
export async function undoDeleteWallet(uid: string, done: DeleteDone, ctx: CurrencyContext): Promise<void> {
  await updateDoc(accountRef(uid, done.walletId), { archived: false });
  if (done.transferId) await deleteTransferWithAggregation(uid, done.transferId);
  if (done.expenseId) await deleteTransactionWithAggregation(uid, done.expenseId, ctx);
  for (const p of done.moved) await updateDoc(bucketLineItemRef(uid, p.bucketId, p.itemId), { accountId: done.walletId });
  if (done.wasLocked > 0 || done.wasFrozen) await updateDoc(accountRef(uid, done.walletId), { lockedAmount: done.wasLocked, frozen: done.wasFrozen });
}
