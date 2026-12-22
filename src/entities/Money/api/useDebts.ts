'use client';

// Every debt, live from the same Firestore data as Dreda: the debts, and
// each one's repayments (its interest is worked out from them).

import { useEffect, useMemo, useState } from 'react';
import { onSnapshot, query, where } from 'firebase/firestore';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { debtsRef, repaymentsRef, transactionsRef } from '@/src/core/shared/firestore/refs';
import { toDisplay, type CurrencyContext } from '@/src/core/shared/firestore/currency';
import { planLikeOf, scheduledLikeOf } from '@/src/core/shared/firestore/debtSchedule';
import { interestTermsOf } from '@/src/core/shared/debt/interest';
import type { DebtPaidFrom, FirestoreDebt, FirestoreRepayment, FirestoreTransaction } from '@/src/core/shared/firestore/types';
import { usePreview } from '@/src/shared/lib/usePreview';
import type { DebtSource } from '../model/debts';
import { SAMPLE_DEBTS } from './sampleDebts';
import { useWallets } from './useWallets';

const walletOf = (p: DebtPaidFrom | null | undefined) => (p?.kind === 'account' || p?.kind === 'savings' ? p.accountId : null);

export function debtSourceOf(d: FirestoreDebt, repayments: FirestoreRepayment[], txWallet: (id: string | null) => string | null, ctx: CurrencyContext): DebtSource {
  const show = (n: number) => toDisplay(ctx, n, d.currency || ctx.base);
  const plan = planLikeOf(d);
  const scheduled = d.paymentPlan.scheduled ?? [];
  const terms = interestTermsOf(d);
  return {
    id: d.id,
    name: d.name,
    lender: d.lender ?? '',
    side: d.direction ?? 'owe',
    status: d.status ?? 'active',
    archived: Boolean(d.archivedAt),
    walletId: d.debtType === 'cash' ? (d.accountId ?? null) : null,
    principal: show(d.principalAmount),
    balance: show(d.currentBalance),
    repaid: show(d.totalRepaid ?? 0),
    startDate: d.startDate.toDate(),
    terms,
    plan: plan && { ...plan, amount: show(plan.amount), nextOverride: plan.nextOverride ? { ...plan.nextOverride, amount: show(plan.nextOverride.amount) } : null },
    planWalletId: walletOf(d.paymentPlan.recurring?.paidFrom),
    planFromLoan: d.paymentPlan.recurring?.paidFrom?.kind === 'loan',
    scheduled: scheduledLikeOf(scheduled).map((s, i) => ({ ...s, amount: s.amount === null ? null : show(s.amount), walletId: walletOf(scheduled[i].paidFrom), note: scheduled[i].note, fromLoan: scheduled[i].paidFrom?.kind === 'loan' })),
    notes: d.notes ?? '',
    repayments: repayments.map((r) => ({ id: r.id, amount: show(r.amount), date: r.date.toDate(), note: r.notes ?? '', walletId: txWallet(r.transactionId), createdAt: r.createdAt?.toDate?.() ?? null })),
    settled: d.settledEvent ? { amount: show(d.settledEvent.amount), date: d.settledEvent.date.toDate() } : null,
    paidOffAt: d.paidOffAt?.toDate?.() ?? null,
    expected:
      d.status === 'planned' && d.expectedDate
        ? {
            amount: show(d.expectedAmount ?? 0),
            date: d.expectedDate.toDate(),
            walletId: d.expectedWalletId ?? d.accountId ?? null,
            confirmed: d.confidence === 'confirmed',
            confidence: d.confidence ?? 'likely',
            repayments: (d.plannedRepayments ?? []).map((r) => ({ date: r.date.toDate(), amount: show(r.amount) })),
          }
        : null,
    firstPlanned: d.outcome && d.expectedAmount ? show(d.expectedAmount) : null,
  };
}

/** Each debt's repayments, one listener a debt, as Dreda's debts list does. */
function useRepayments(uid: string | undefined, ids: string) {
  const [byDebt, setByDebt] = useState<{ key: string; lists: Record<string, FirestoreRepayment[]> }>({ key: '', lists: {} });
  const [failed, setFailed] = useState(false);
  const key = uid && ids ? `${uid}:${ids}` : '';
  useEffect(() => {
    if (!uid || !ids) return;
    const stops = ids.split(',').map((id) =>
      onSnapshot(
        repaymentsRef(uid, id),
        (snap) => {
          const list = snap.docs.map((x) => ({ ...(x.data() as FirestoreRepayment), id: x.id }));
          setByDebt((now) => ({ key, lists: { ...(now.key === key ? now.lists : {}), [id]: list } }));
        },
        () => setFailed(true),
      ),
    );
    return () => stops.forEach((stop) => stop());
  }, [uid, ids, key]);
  const lists = byDebt.key === key ? byDebt.lists : {};
  return { lists, loaded: !key || ids.split(',').every((id) => id in lists), failed };
}

/** Which wallet each of a debt's entries used, for "from Cash bag" on its page. */
export function useDebtWallets(debtId: string): (transactionId: string | null) => string | null {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const { data } = useFirestoreCollection<FirestoreTransaction>(useMemo(() => (uid ? query(transactionsRef(uid), where('linkedDebtId', '==', debtId)) : null), [uid, debtId]));
  return useMemo(() => {
    const byId = new Map(data.map((t) => [t.id, t.accountId]));
    return (id) => (id ? (byId.get(id) ?? null) : null);
  }, [data]);
}

export interface DebtsData {
  loading: boolean;
  failed: boolean;
  now: Date;
  debts: DebtSource[];
  wallets: { id: string; name: string; balance: number; frozen: boolean }[];
  walletName: (id: string | null) => string;
}

export function useDebts(txWallet?: (id: string | null) => string | null): DebtsData {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const { wallets, accounts, now, ctx, loading: walletsLoading } = useWallets();
  const { data: docs, loading: debtsLoading, error } = useFirestoreCollection<FirestoreDebt>(useMemo(() => (uid ? query(debtsRef(uid)) : null), [uid]));
  const ids = useMemo(() => docs.map((d) => d.id).sort().join(','), [docs]);
  const repayments = useRepayments(uid, ids);

  return useMemo((): DebtsData => {
    const name = (id: string | null) => wallets.find((w) => w.id === id)?.name ?? accounts.find((a) => a.id === id)?.name ?? 'A closed wallet';
    const choices = wallets.map((w) => ({ id: w.id, name: w.name, balance: w.balance, frozen: w.frozen }));
    if (preview) return { loading: false, failed: false, now, debts: SAMPLE_DEBTS, wallets: choices, walletName: name };
    const loading = preview === null || !uid || walletsLoading || debtsLoading || !repayments.loaded;
    const failed = Boolean(error) || repayments.failed;
    return {
      loading: loading && !failed,
      failed,
      now,
      debts: ctx && !loading ? docs.map((d) => debtSourceOf(d, repayments.lists[d.id] ?? [], txWallet ?? (() => null), ctx)) : [],
      wallets: choices,
      walletName: name,
    };
  }, [preview, uid, wallets, accounts, now, ctx, walletsLoading, debtsLoading, docs, error, repayments.loaded, repayments.failed, repayments.lists, txWallet]);
}
