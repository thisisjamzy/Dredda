'use client';

import { useMemo } from 'react';
import { unexplainedIn } from '@/src/core/ledger';
import { useLedgerData } from '@/src/core/ledger/client';
import { gapId } from '../model/entry';
import { paymentsOf, returnsOf, type PayGap, type MonthReturn, type PlannedPayment } from '../model/payments';
import type { HomeWallet } from '../model/home';
import { useBudget, type BudgetData } from './useBudget';
import { useDebts } from './useDebts';
import { useInvestments } from './useInvestments';

export interface PaymentsData {
  loading: boolean;
  failed: boolean;
  now: Date;
  month: string;
  /** Everything due or paid in the month, from baskets and debts. */
  payments: PlannedPayment[];
  /** Investment returns due or received in the month: money coming in. */
  returns: MonthReturn[];
  wallets: HomeWallet[];
  walletName: (id: string | null) => string;
  budget: BudgetData;
  /** Unexplained money of a wallet, which a payment can explain. */
  gaps: PayGap[];
}

/** One month of the Payments calendar, live from the month budget, the debts and the investments. */
export function usePayments(month: string | null): PaymentsData {
  const budget = useBudget(month);
  const debts = useDebts();
  const investments = useInvestments();
  const l = useLedgerData();
  const book = l.status === 'ready' ? l.book : null;
  return useMemo(() => {
    const loading = budget.loading || debts.loading || investments.loading;
    return {
      loading,
      failed: debts.failed || investments.failed,
      now: budget.now,
      month: budget.month,
      payments: loading ? [] : paymentsOf(budget.budget, debts.debts, budget.now),
      returns: loading ? [] : returnsOf(investments.investments, budget.month, budget.now),
      wallets: budget.wallets,
      walletName: budget.walletName,
      budget,
      gaps: book ? [...unexplainedIn(book)].filter(([, n]) => n < -0.5).map(([w, n]) => ({ id: gapId(w), name: `Unexplained in ${book.wallet.get(w)?.name ?? 'a wallet'}`, missing: -n })) : [],
    };
  }, [budget, debts, investments, book]);
}
