'use client';

// One transaction or transfer for the details panel. An id is looked up
// as both, as Dreda does, since a link's kind is only a hint. Also: how
// far its basket is paid in that month, and what its wallet held right
// after it (the balance now, less everything recorded on that wallet since).

import { useMemo } from 'react';
import { query, where } from 'firebase/firestore';
import { useFirestoreCollection, useFirestoreDoc } from '@/src/core/shared/firestore/hooks';
import { transactionRef, transactionsRef, transferRef, transfersRef } from '@/src/core/shared/firestore/refs';
import { useAccounts, useCurrencyContext } from '@/src/core/shared/firestore/queries';
import { toDisplay } from '@/src/core/shared/firestore/currency';
import type { FirestoreTransaction, FirestoreTransfer } from '@/src/core/shared/firestore/types';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { useMonthBudget } from '@/src/core/shared/hooks/useMonthBudget';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { recordedAt } from '@/src/core/shared/time/recordedAt';
import { usePreview } from '@/src/shared/lib/usePreview';
import { ledgerRows, type LedgerNames, type LedgerRow } from '../model/ledger';
import { SAMPLE_WALLETS } from './sampleHome';
import { SAMPLE_BASKET_PROGRESS, sampleLedger } from './sampleLedger';

export interface LedgerEntry {
  row: LedgerRow;
  /** The stored record, for writes (Add to a basket). Null in the preview. */
  doc: FirestoreTransaction | null;
  basket: { paid: number; planned: number } | null;
  /** The wallet's balance right after it; null while unknown. */
  balanceAfter: number | null;
}

const LATER_CAP = 500;

function sampleEntry(id: string): LedgerEntry | null {
  const rows = sampleLedger();
  const row = rows.find((r) => r.id === id);
  if (!row) return null;
  const wallet = SAMPLE_WALLETS.find((w) => w.id === row.walletIds[0]);
  const later = rows.filter((r) => r.date > row.date);
  const effect = (r: LedgerRow) => {
    if (r.kind !== 'transfer') return r.walletIds[0] === row.walletIds[0] ? r.amount : 0;
    if (r.walletIds[0] === row.walletIds[0]) return r.amount - r.charge;
    return r.walletIds[1] === row.walletIds[0] ? -r.amount : 0;
  };
  return {
    row,
    doc: null,
    basket: row.bucketId ? (SAMPLE_BASKET_PROGRESS[row.bucketId] ?? null) : null,
    balanceAfter: wallet ? wallet.balance - later.reduce((sum, r) => sum + effect(r), 0) : null,
  };
}

export function useLedgerEntry(id: string, names: LedgerNames) {
  const { user, loading: authLoading } = useFirebaseUser();
  const uid = user?.uid;
  const preview = usePreview();
  const { data: tx, loading: txLoading } = useFirestoreDoc<FirestoreTransaction>(useMemo(() => (uid ? transactionRef(uid, id) : null), [uid, id]));
  const { data: tr, loading: trLoading } = useFirestoreDoc<FirestoreTransfer>(useMemo(() => (uid ? transferRef(uid, id) : null), [uid, id]));
  const { data: accounts } = useAccounts();
  const { ctx } = useCurrencyContext();

  const date = tx ? recordedAt(tx).date : tr ? recordedAt(tr).date : null;
  const month = tx?.bucketItem && date ? monthKeyOf(date) : null;
  const budget = useMonthBudget(month);

  // Everything recorded on the same wallet after it.
  const walletId = tx?.accountId ?? null;
  const since = tx?.date ?? null;
  const laterTx = useFirestoreCollection<FirestoreTransaction>(
    useMemo(() => (uid && walletId && since ? query(transactionsRef(uid), where('accountId', '==', walletId), where('date', '>', since)) : null), [uid, walletId, since]),
  );
  const laterOut = useFirestoreCollection<FirestoreTransfer>(
    useMemo(() => (uid && walletId && since ? query(transfersRef(uid), where('fromAccountId', '==', walletId), where('date', '>', since)) : null), [uid, walletId, since]),
  );
  const laterIn = useFirestoreCollection<FirestoreTransfer>(
    useMemo(() => (uid && walletId && since ? query(transfersRef(uid), where('toAccountId', '==', walletId), where('date', '>', since)) : null), [uid, walletId, since]),
  );

  return useMemo((): { entry: LedgerEntry | null; loading: boolean; missing: boolean } => {
    if (preview) {
      const entry = sampleEntry(id);
      return { entry, loading: false, missing: !entry };
    }
    const loading = authLoading || txLoading || trLoading;
    const rows = ledgerRows(
      tx ? [{ ...tx, date: recordedAt(tx).date, bucketItem: tx.bucketItem ?? null, fixed: Boolean(tx.isDebtRepayment || tx.isUnjustifiedAdjustment || tx.linkedInvestmentId) }] : [],
      !tx && tr ? [{ ...tr, date: recordedAt(tr).date }] : [],
      names,
    );
    const row = rows[0];
    if (!row) return { entry: null, loading, missing: !loading && Boolean(uid) };

    let basket: LedgerEntry['basket'] = null;
    if (row.bucketId && !budget.loading) {
      const items = budget.budget.items.filter((i) => i.bucketId === row.bucketId);
      basket = { paid: items.reduce((s, i) => s + i.actual, 0), planned: items.reduce((s, i) => s + i.available, 0) };
    }

    let balanceAfter: number | null = null;
    const account = accounts.find((a) => a.id === walletId);
    const later = [laterTx, laterOut, laterIn];
    if (tx && account && !tx.isFrozenSavings && later.every((l) => !l.loading && l.data.length < LATER_CAP)) {
      const signed = (t: FirestoreTransaction) => t.signedAmount ?? (t.direction === 'Inflow' ? t.amount : -t.amount);
      const change =
        laterTx.data.filter((t) => !t.isFrozenSavings).reduce((s, t) => s + signed(t), 0) -
        laterOut.data.reduce((s, t) => s + t.amount + (t.charges ?? 0), 0) +
        laterIn.data.reduce((s, t) => s + t.amount, 0);
      balanceAfter = toDisplay(ctx, account.currentBalance - change, account.currency);
    }
    return { entry: { row, doc: tx ?? null, basket, balanceAfter }, loading, missing: false };
  }, [preview, id, authLoading, txLoading, trLoading, tx, tr, names, uid, budget, accounts, walletId, laterTx, laterOut, laterIn, ctx]);
}
