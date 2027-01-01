'use client';

// Creating, editing, blocking and deleting a wallet. What it holds at the
// start is an entry of its own. Deleting hides it, once its money has gone
// to another wallet, so it can be undone.

import { Timestamp } from 'firebase/firestore';
import { makeEntry, makeWallet, type Wallet } from '@/src/core/ledger';
import { openLedger } from '@/src/core/ledger/client';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import type { WalletTone } from '../model/home';
import { Draft, todayHere, type Undo } from './ledgerDraft';

const TYPE: Record<string, Wallet['type']> = { 'Savings Account': 'savings', 'Prepaid Card': 'prepaid', 'Current Account': 'current', 'Bank Account': 'current', 'Mobile Money': 'mobile_money', 'E-wallet': 'mobile_money', Cash: 'cash' };
export const walletTypeOf = (type: string): Wallet['type'] => TYPE[type] ?? 'current';
const short = (shortName: string, name: string) => shortName.trim().slice(0, 5) || name.slice(0, 5);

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

export async function createWallet(_uid: string, input: NewWallet): Promise<string> {
  // The id the form already showed the wallet number for, else a new one.
  const id = input.id ?? crypto.randomUUID();
  const name = input.name.trim();
  const { store, uid } = openLedger();
  const stamp = { by: uid, now: Timestamp.now() };
  const n = input.startingBalance;
  await store.saveWallet(
    makeWallet({ id, name, shortName: short(input.shortName, name), type: walletTypeOf(input.type), currency: input.currency, blocked: input.blocked, use: input.use, colour: input.colour ?? input.tone }, stamp),
    n ? makeEntry({ id: `open:${id}`, type: 'adjustment', reason: 'opening', day: todayHere(), amount: Math.abs(n), [n > 0 ? 'toWalletId' : 'fromWalletId']: id, description: 'What it held when it was added' }, stamp) : null,
  );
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

export async function editWallet(_uid: string, walletId: string, changes: WalletChanges): Promise<void> {
  const name = changes.name.trim();
  const d = new Draft();
  d.setWallet(walletId, { name, shortName: short(changes.shortName, name), type: walletTypeOf(changes.type), blocked: changes.blocked, use: changes.use, colour: changes.colour ?? changes.tone });
  await d.save();
}

/** Block (count as savings) or unblock. */
export async function setBlocked(_uid: string, walletId: string, blocked: boolean): Promise<void> {
  const d = new Draft();
  d.setWallet(walletId, { blocked });
  await d.save();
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
  undo: Undo;
}

export async function deleteWallet(_uid: string, plan: DeletePlan, _ctx?: CurrencyContext, _was?: { lockedAmount: number; frozen: boolean }): Promise<DeleteDone> {
  const d = new Draft();
  const day = todayHere();
  const held = d.book.wallet.get(plan.walletId)?.balance ?? 0;
  if (held > 0 && plan.recordAsExpense) d.addEntry({ type: 'out', day, amount: held, fromWalletId: plan.walletId, description: `Closing ${plan.walletName}` });
  else if (held > 0 && plan.toWalletId) {
    const [from, to] = [d.currencyOf(plan.walletId), d.currencyOf(plan.toWalletId)];
    const home = d.book.ledger.homeCurrency;
    const rate = (c: string) => (c === home ? 1 : (d.book.rateOn?.(c, day) ?? null));
    const [a, b] = [rate(from), rate(to)];
    d.addEntry({ type: 'transfer', day, amount: held, fromWalletId: plan.walletId, toWalletId: plan.toWalletId, toAmount: from === to || a == null || b == null ? null : (held * a) / b, description: `Deleting ${plan.walletName}` });
  }
  if (plan.toWalletId) for (const p of plan.payments) if (d.hasItem(p.itemId)) d.setItem(p.itemId, { fromWalletId: plan.toWalletId });
  d.setWallet(plan.walletId, { visibility: 'archived' });
  return { undo: await d.save() };
}

/** Undo a delete: the wallet comes back with its money and its payments. */
export const undoDeleteWallet = (_uid: string, done: DeleteDone, _ctx?: CurrencyContext): Promise<void> => done.undo();
