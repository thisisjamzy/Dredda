'use client';

import { useMemo } from 'react';
import { paymentsOf, type PlannedPayment } from '../model/payments';
import type { HomeWallet } from '../model/home';
import { useBudget, type BudgetData } from './useBudget';
import { useDebts } from './useDebts';

export interface PaymentsData {
  loading: boolean;
  failed: boolean;
  now: Date;
  month: string;
  /** Everything due or paid in the month, from baskets and debts. */
  payments: PlannedPayment[];
  wallets: HomeWallet[];
  walletName: (id: string | null) => string;
  budget: BudgetData;
}

/** One month of the Payments calendar, live from the month budget and the debts. */
export function usePayments(month: string | null): PaymentsData {
  const budget = useBudget(month);
  const debts = useDebts();
  return useMemo(() => {
    const loading = budget.loading || debts.loading;
    return {
      loading,
      failed: debts.failed,
      now: budget.now,
      month: budget.month,
      payments: loading ? [] : paymentsOf(budget.budget, debts.debts, budget.now),
      wallets: budget.wallets,
      walletName: budget.walletName,
      budget,
    };
  }, [budget, debts]);
}
