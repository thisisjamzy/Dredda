'use client';

// One wallet's page, read live: the wallet itself, everything that went in
// or out of it (its transactions and both sides of its transfers, newest
// first, up to HISTORY_CAP each), this month's payments due from it and the
// balance checks. Reads match Dreda's indexes (accountId, fromAccountId and
// toAccountId each with date descending).

import { useChecks, useRecords } from '@/src/core/ledger/client';
import { useMemo } from 'react';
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

  const tx = useRecords('transactions', (t) => t.accountId === walletId, [walletId], !(uid && !preview));
  const out = useRecords('transfers', (t) => t.fromAccountId === walletId, [walletId], !(uid && !preview));
  const into = useRecords('transfers', (t) => t.toAccountId === walletId, [walletId], !(uid && !preview));
  const checks = useChecks(!uid || Boolean(preview));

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
