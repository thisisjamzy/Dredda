'use client';

// Every investment, live: the records (users/{uid}/investments, Dredda's
// own) and the transactions that point at them, which hold the money.

import { useMemo } from 'react';
import { query, where } from 'firebase/firestore';
import { toDisplay, type CurrencyContext } from '@/src/core/shared/firestore/currency';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { investmentsRef, transactionsRef } from '@/src/core/shared/firestore/refs';
import { countsInFigures, type FirestoreInvestment, type FirestoreTransaction } from '@/src/core/shared/firestore/types';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import type { InvestmentSource } from '../model/investments';
import { SAMPLE_INVESTMENTS, SAMPLE_TONTINE } from './sampleInvestments';
import { useWallets } from './useWallets';

export function investmentSourceOf(d: FirestoreInvestment, txs: FirestoreTransaction[], inWallet: (n: number, walletId: string) => number, ctx: CurrencyContext): InvestmentSource {
  const show = (n: number) => toDisplay(ctx, n, d.currency || ctx.base);
  return {
    id: d.id,
    name: d.name,
    runBy: d.runBy ?? '',
    notes: d.notes ?? '',
    startDate: d.startDate.toDate(),
    endDate: d.endDate?.toDate() ?? null,
    capitalBackOn: d.capitalBackOn?.toDate() ?? null,
    opening: d.opening ? { putIn: show(d.opening.putIn), returned: show(d.opening.returned), walletId: d.opening.walletId } : null,
    plan: d.plan ? { ...d.plan, value: d.plan.mode === 'fixed' ? show(d.plan.value) : d.plan.value, first: d.plan.first.toDate(), from: d.plan.from.toDate() } : null,
    missed: d.missed ?? [],
    closed: d.closed ? { way: d.closed.way, date: d.closed.date.toDate() } : null,
    basketItem: d.basketItem ?? null,
    currency: d.currency || ctx.base,
    putPlan: d.putPlan ? { amounts: d.putPlan.amounts.map((a) => ({ from: a.from, amount: show(a.amount) })), every: d.putPlan.every, first: d.putPlan.first.toDate(), walletId: d.putPlan.walletId } : null,
    periods: d.periods ?? [],
    covers: d.covers ?? [],
    entries: [
      ...(d.settled ?? []).map((x) => ({ id: `settled:${x.due}`, part: 'return' as const, amount: show(x.amount), date: new Date(`${x.due}T00:00`), walletId: '', note: d.name, due: x.due })),
      ...txs
      .filter((t) => t.investmentPart && countsInFigures(t))
      .map((t) => ({ id: t.id, part: t.investmentPart!, amount: inWallet(t.amount, t.accountId), date: t.date.toDate(), walletId: t.accountId, note: t.description ?? '', due: t.investmentDue ?? null, elsewhere: Boolean(t.bucketItem || t.incomeLineId), paid: { item: t.bucketItem ?? null, incomeId: t.fundingLineId, said: !t.fundingSource } })),
    ],
  };
}

export interface InvestmentsData {
  loading: boolean;
  failed: boolean;
  now: Date;
  investments: InvestmentSource[];
  wallets: { id: string; name: string; balance: number; frozen: boolean }[];
  walletName: (id: string | null) => string;
}

export function useInvestments(): InvestmentsData {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const { wallets, accounts, now, ctx, loading: walletsLoading } = useWallets();
  const { data: docs, loading: docsLoading, error: docsError } = useFirestoreCollection<FirestoreInvestment>(useMemo(() => (uid ? query(investmentsRef(uid)) : null), [uid]));
  // Any id at all: only an investment's entries have the field.
  const { data: txs, loading: txsLoading, error: txsError } = useFirestoreCollection<FirestoreTransaction>(useMemo(() => (uid ? query(transactionsRef(uid), where('linkedInvestmentId', '>', '')) : null), [uid]));

  return useMemo((): InvestmentsData => {
    const walletName = (id: string | null) => wallets.find((w) => w.id === id)?.name ?? accounts.find((a) => a.id === id)?.name ?? 'A closed wallet';
    const choices = wallets.map((w) => ({ id: w.id, name: w.name, balance: w.balance, frozen: w.frozen }));
    if (preview) return { loading: false, failed: false, now, investments: [...SAMPLE_INVESTMENTS, SAMPLE_TONTINE], wallets: choices, walletName };
    const failed = Boolean(docsError || txsError);
    const loading = !failed && (preview === null || !uid || walletsLoading || docsLoading || txsLoading);
    if (!ctx || loading || failed) return { loading, failed, now, investments: [], wallets: choices, walletName };
    const currencyOf = new Map(accounts.map((a) => [a.id, a.currency]));
    const inWallet = (n: number, id: string) => toDisplay(ctx, n, currencyOf.get(id) ?? ctx.base);
    return {
      loading,
      failed,
      now,
      investments: docs.map((d) => investmentSourceOf(d, txs.filter((t) => t.linkedInvestmentId === d.id), inWallet, ctx)),
      wallets: choices,
      walletName,
    };
  }, [preview, uid, wallets, accounts, now, ctx, walletsLoading, docs, docsLoading, docsError, txs, txsLoading, txsError]);
}
