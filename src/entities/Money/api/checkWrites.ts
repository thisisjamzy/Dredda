// Counting wallets, and taking a count back. Each wallet that differs then
// shows what was counted, and the difference waits to be explained.

import { Timestamp } from 'firebase/firestore';
import { openLedger, todayHere } from '@/src/core/ledger/client';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { Draft, type Undo } from './ledgerDraft';

/** Sets each counted wallet to what was counted. */
export async function reconcileWallets(_uid: string, reported: Record<string, number>): Promise<void> {
  const { store, book } = openLedger();
  const wallets = Object.fromEntries(Object.entries(reported).map(([id, held]) => [id, { held, dredda: book.wallet.get(id)?.balance ?? 0 }]));
  await store.recordCheck({ id: crypto.randomUUID(), at: Timestamp.now(), from: null, to: todayHere(), wallets, notes: null });
}

export interface RevertWords {
  /** Entries reverting would delete. None now: what was recorded since stays. */
  entries: number;
  laterChecks: number;
  wallets: number;
}

export async function revertPreview(_uid: string, id: string): Promise<RevertWords> {
  const { book } = openLedger();
  return { entries: 0, laterChecks: 0, wallets: book.active.filter((e) => e.checkId === id).length };
}

export async function revertCheck(_uid: string, id: string, _ctx?: CurrencyContext): Promise<void> {
  const { store, book } = openLedger();
  await store.undoCheck(id, book, todayHere());
}

/** Stop asking about money that could not be explained. It stays in the history. */
export async function acceptUnexplained(ids: string[]): Promise<Undo> {
  const d = new Draft();
  for (const id of ids) d.setEntry(id, { reason: 'accepted' });
  return d.save();
}
