'use client';

// The Transactions list, read live from the same Firestore data as Dreda.
// Two hooks so the filter fields can exist before the records are read:
// the names (wallets, baskets, items, categories) first, then the records
// for the window a date filter asks for. As in Dreda, the open list reads
// the newest PAGE_SIZE of each; a date filter reads its whole window.

import { useMemo } from 'react';
import { limit, orderBy, query, Timestamp, where, type CollectionReference, type Query } from 'firebase/firestore';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { bucketsRef, investmentsRef, transactionsRef, transfersRef } from '@/src/core/shared/firestore/refs';
import { useAccounts, useCategories, useCurrencyContext } from '@/src/core/shared/firestore/queries';
import { toDisplay, toDisplayAt } from '@/src/core/shared/firestore/currency';
import { countsInFigures, type FirestoreBucket, type FirestoreInvestment, type FirestoreTransaction, type FirestoreTransfer } from '@/src/core/shared/firestore/types';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { useBucketLineItemsByBucket } from '@/src/core/shared/hooks/useBucketLineItemsByBucket';
import { recordedAt } from '@/src/core/shared/time/recordedAt';
import { usePreview } from '@/src/shared/lib/usePreview';
import { ledgerRows, type LedgerNames, type LedgerRow, type LedgerTransfer, type LedgerTx } from '../model/ledger';
import type { LedgerLookups } from '../model/ledgerFields';
import { SAMPLE_WALLETS } from './sampleHome';
import { SAMPLE_LOOKUPS, SAMPLE_NAMES, sampleLedger } from './sampleLedger';

export const PAGE_SIZE = 300;
/** A chosen date window reads everything in it, up to this. */
export const WINDOW_CAP = 2000;

export interface LedgerWallet {
  id: string;
  name: string;
  balance: number;
  /** Frozen, or money locked away in it. */
  blocked: boolean;
}

/** Names for the rows and the filter fields, and each wallet's balance. */
export function useLedgerLookups() {
  const { user } = useFirebaseUser();
  const uid = user?.uid;
  const preview = usePreview();
  const { data: accounts, loading: accountsLoading } = useAccounts();
  const { data: categories, loading: categoriesLoading } = useCategories();
  const { ctx, loading: ctxLoading } = useCurrencyContext();
  const { data: buckets, loading: bucketsLoading } = useFirestoreCollection<FirestoreBucket>(
    // Archived ones too, so an old payment still shows the basket it paid.
    useMemo(() => (uid ? query(bucketsRef(uid)) : null), [uid]),
  );
  const { itemsByBucket } = useBucketLineItemsByBucket(buckets);
  const { data: investments } = useFirestoreCollection<FirestoreInvestment>(useMemo(() => (uid ? query(investmentsRef(uid)) : null), [uid]));

  return useMemo(() => {
    if (preview) {
      return {
        loading: false,
        lookups: SAMPLE_LOOKUPS,
        names: SAMPLE_NAMES,
        wallets: SAMPLE_WALLETS.map((w): LedgerWallet => ({ id: w.id, name: w.name, balance: w.balance, blocked: w.type === 'Savings Account' })),
      };
    }
    const account = new Map(accounts.map((a) => [a.id, a]));
    const category = new Map(categories.map((c) => [c.id, c.name]));
    const basket = new Map(buckets.map((b) => [b.id, b.name]));
    const items = Object.values(itemsByBucket).flat();
    const lookups: LedgerLookups = {
      wallets: accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name })),
      baskets: buckets.filter((b) => !b.archived).map((b) => ({ id: b.id, name: b.name })),
      items: items.map((i) => ({ id: i.id, name: i.name, bucketId: i.goalId })),
      categories: categories.map((c) => ({ id: c.id, name: c.name })),
      investments: investments.map((i) => ({ id: i.id, name: i.name })),
    };
    const names: LedgerNames = {
      wallet: (id) => account.get(id)?.name ?? 'A wallet',
      category: (id) => (id ? (category.get(id) ?? '') : ''),
      basket: (id) => basket.get(id) ?? 'A basket',
      item: (b, i) => itemsByBucket[b]?.find((x) => x.id === i)?.name ?? null,
      display: (n, walletId, at) => toDisplayAt(ctx, n, account.get(walletId)?.currency ?? ctx.base, at),
    };
    const wallets = accounts
      .filter((a) => !a.archived)
      .map((a): LedgerWallet => ({
        id: a.id,
        name: a.name,
        balance: toDisplay(ctx, a.currentBalance, a.currency),
        blocked: Boolean(a.frozen || a.notSpendable) || a.type === 'Savings Account' || (a.lockedAmount ?? 0) > 0,
      }));
    return { loading: accountsLoading || categoriesLoading || ctxLoading || bucketsLoading, lookups, names, wallets };
  }, [preview, accounts, categories, buckets, itemsByBucket, investments, ctx, accountsLoading, categoriesLoading, ctxLoading, bucketsLoading]);
}

/** A transaction as the ledger reads it, or null when it never shows (left
 *  out of the figures, or the paired half of a transfer). */
export function ledgerTxOf(t: FirestoreTransaction): LedgerTx | null {
  if (!countsInFigures(t) || t.pairedTransferId) return null;
  return {
    ...t,
    date: recordedAt(t).date,
    bucketItem: t.bucketItem ?? null,
    fixed: Boolean(t.isDebtRepayment || t.isUnjustifiedAdjustment || t.linkedInvestmentId),
    investment: t.linkedInvestmentId && t.investmentPart ? { id: t.linkedInvestmentId, part: t.investmentPart } : null,
  };
}

export function ledgerTransferOf(t: FirestoreTransfer): LedgerTransfer {
  return { ...t, date: recordedAt(t).date };
}

function recordsQuery<T>(ref: CollectionReference<T>, from: number | null, to: number | null): Query<T> {
  if (from === null || to === null) return query(ref, orderBy('date', 'desc'), limit(PAGE_SIZE));
  return query(ref, where('date', '>=', Timestamp.fromMillis(from)), where('date', '<=', Timestamp.fromMillis(to)), orderBy('date', 'desc'), limit(WINDOW_CAP));
}

/** The rows for a date window (null: the newest PAGE_SIZE). */
export function useLedger(window: { from: number; to: number } | null, names: LedgerNames) {
  const { user } = useFirebaseUser();
  const uid = user?.uid;
  const preview = usePreview();
  const from = window?.from ?? null;
  const to = window?.to ?? null;

  const txQuery = useMemo(() => (uid ? recordsQuery(transactionsRef(uid), from, to) : null), [uid, from, to]);
  const trQuery = useMemo(() => (uid ? recordsQuery(transfersRef(uid), from, to) : null), [uid, from, to]);
  const { data: txDocs, loading: txLoading, error: txError } = useFirestoreCollection<FirestoreTransaction>(txQuery);
  const { data: trDocs, loading: trLoading, error: trError } = useFirestoreCollection<FirestoreTransfer>(trQuery);

  return useMemo((): { rows: LedgerRow[]; loading: boolean; capped: boolean; error: Error | null } => {
    if (preview) return { rows: sampleLedger(), loading: false, capped: false, error: null };
    const rows = ledgerRows(
      txDocs.map(ledgerTxOf).filter((t): t is LedgerTx => t !== null),
      trDocs.map(ledgerTransferOf),
      names,
    );
    const cap = from === null ? PAGE_SIZE : WINDOW_CAP;
    return {
      rows,
      loading: txLoading || trLoading,
      capped: txDocs.length >= cap || trDocs.length >= cap,
      error: (txError ?? trError ?? null) as Error | null,
    };
  }, [preview, txDocs, trDocs, names, txLoading, trLoading, txError, trError, from]);
}
