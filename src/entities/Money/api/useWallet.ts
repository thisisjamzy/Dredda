'use client';

// One wallet's page, read live: the wallet itself, everything that went in
// or out of it (its transactions and both sides of its transfers, newest
// first, up to HISTORY_CAP each), this month's payments due from it and the
// balance checks. Reads match Dreda's indexes (accountId, fromAccountId and
// toAccountId each with date descending).

import { useMemo } from 'react';
import { limit, orderBy, query, where } from 'firebase/firestore';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { reconciliationsRef, transactionsRef, transfersRef } from '@/src/core/shared/firestore/refs';
import type { FirestoreReconciliation, FirestoreTransaction, FirestoreTransfer } from '@/src/core/shared/firestore/types';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import { ledgerRows, type LedgerNames, type LedgerRow, type LedgerTx } from '../model/ledger';
import { rowsFor, type CheckDoc, type DuePayment } from '../model/walletDetail';
import { SAMPLE_CHECKS, samplePayments, sampleWalletRows } from './sampleWallets';
import { ledgerTransferOf, ledgerTxOf } from './useLedger';
import type { HomeItem } from '../model/home';

export const HISTORY_CAP = 1000;

/** This month's payments from a wallet that still need money. */
export function paymentsFrom(items: HomeItem[], walletId: string): DuePayment[] {
  return items
    .filter((i) => i.type !== 'Income' && !i.archived && !i.closed && i.accountId === walletId && i.available - i.actual > 0.5)
    .map((i) => ({ key: i.key, bucketId: i.bucketId, name: i.name, basket: i.bucketName, due: i.due, amount: i.available - i.actual }));
}

export function useWalletActivity(walletId: string, names: LedgerNames, items: HomeItem[]) {
  const { user } = useFirebaseUser();
  const uid = user?.uid;
  const preview = usePreview();

  const tx = useFirestoreCollection<FirestoreTransaction>(
    useMemo(() => (uid && !preview ? query(transactionsRef(uid), where('accountId', '==', walletId), orderBy('date', 'desc'), limit(HISTORY_CAP)) : null), [uid, preview, walletId]),
  );
  const out = useFirestoreCollection<FirestoreTransfer>(
    useMemo(() => (uid && !preview ? query(transfersRef(uid), where('fromAccountId', '==', walletId), orderBy('date', 'desc'), limit(HISTORY_CAP)) : null), [uid, preview, walletId]),
  );
  const into = useFirestoreCollection<FirestoreTransfer>(
    useMemo(() => (uid && !preview ? query(transfersRef(uid), where('toAccountId', '==', walletId), orderBy('date', 'desc'), limit(HISTORY_CAP)) : null), [uid, preview, walletId]),
  );
  const checks = useFirestoreCollection<FirestoreReconciliation>(
    useMemo(() => (uid && !preview ? query(reconciliationsRef(uid), orderBy('performedAt', 'desc'), limit(30)) : null), [uid, preview]),
  );

  return useMemo((): { rows: LedgerRow[]; checks: CheckDoc[]; payments: DuePayment[]; loading: boolean; capped: boolean; error: Error | null } => {
    if (preview) return { rows: rowsFor(sampleWalletRows(), walletId), checks: SAMPLE_CHECKS, payments: samplePayments(walletId), loading: false, capped: false, error: null };
    // Frozen savings never touch the balance (Dreda's walletFlows), so they stay out here too.
    const txs = tx.data
      .filter((t) => !t.isFrozenSavings)
      .map(ledgerTxOf)
      .filter((t): t is LedgerTx => t !== null);
    const transfers = [...out.data, ...into.data.filter((t) => t.fromAccountId !== walletId)].map(ledgerTransferOf);
    return {
      rows: rowsFor(ledgerRows(txs, transfers, names), walletId),
      checks: checks.data.map((c) => ({
        performedAt: c.performedAt.toDate(),
        reportedBalances: c.reportedBalances ?? {},
        ledgerBalancesAtTime: c.ledgerBalancesAtTime ?? {},
        adjustments: c.adjustments,
        windowFrom: c.windowFrom?.toDate() ?? null,
        windowTo: c.windowTo?.toDate() ?? null,
      })),
      payments: paymentsFrom(items, walletId),
      loading: tx.loading || out.loading || into.loading || checks.loading,
      capped: tx.data.length >= HISTORY_CAP || out.data.length >= HISTORY_CAP || into.data.length >= HISTORY_CAP,
      error: (tx.error ?? out.error ?? into.error ?? null) as Error | null,
    };
  }, [preview, walletId, tx.data, out.data, into.data, checks.data, tx.loading, out.loading, into.loading, checks.loading, tx.error, out.error, into.error, names, items]);
}
