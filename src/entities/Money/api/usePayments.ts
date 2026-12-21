'use client';

import { useMemo } from 'react';
import { paymentsOf, returnsOf, type MonthReturn, type PlannedPayment } from '../model/payments';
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
}

/** One month of the Payments calendar, live from the month budget, the debts and the investments. */
export function usePayments(month: string | null): PaymentsData {
  const budget = useBudget(month);
  const debts = useDebts();
  const investments = useInvestments();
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
    };
  }, [budget, debts, investments]);
}
