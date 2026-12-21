'use client';

// Everything Analytics reads: entries since the start of last year, each
// month's expected income, the balance checks, the debts and the savings
// baskets.

import { useMemo, useState } from 'react';
import { addMonths, monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { usePreview } from '@/src/shared/lib/usePreview';
import { plannedSpendingLeft, type AnalyticsIncome, type AnalyticsInput } from '../model/analytics';
import { sampleAnalytics } from './sampleAnalytics';
import { useBaskets } from './useBaskets';
import { useDebts } from './useDebts';
import { useFinance } from './useFinance';
import { useInvestments } from './useInvestments';

export interface AnalyticsData {
  loading: boolean;
  failed: boolean;
  input: AnalyticsInput;
}

export function useAnalytics(): AnalyticsData {
  const preview = usePreview();
  const [now] = useState(() => new Date());
  const money = useFinance(useMemo(() => new Date(now.getFullYear() - 1, 0, 1), [now]));
  const { plans, loading: plansLoading } = useBaskets();
  const { debts, loading: debtsLoading, failed: debtsFailed } = useDebts();
  const inv = useInvestments();

  return useMemo((): AnalyticsData => {
    if (preview) return { loading: false, failed: false, input: { ...sampleAnalytics(), investments: inv.investments } };
    const failed = money.failed || debtsFailed || inv.failed;
    const loading = !failed && (money.loading || plansLoading || debtsLoading || inv.loading);
    const month = monthKeyOf(now);
    const income = (key: string): AnalyticsIncome[] =>
      money
        .budgetOf(key)
        // Money to be borrowed is not income.
        .items.filter((i) => i.type === 'Income' && i.incomeSubtype !== 'debt_financing' && !i.archived && !i.closed)
        .map((i) => ({ itemId: i.itemId, name: i.name, month: key, walletId: i.accountId ?? i.toAccountId, available: i.available, actual: i.actual, unitAmount: i.unitAmount, dueDates: i.dueDates }));
    const goal = plans
      .filter((p) => p.flow === 'savings' && (p.target ?? 0) > 0)
      .map((p) => ({ id: p.id, name: p.name, target: p.target!, saved: p.paidEver, monthly: p.planned[month] ?? p.planned[addMonths(month, 1)] ?? 0 }))
      .sort((a, b) => b.saved - a.saved)[0];
    return {
      loading,
      failed,
      input: {
        now,
        txs: money.txs,
        transfers: money.transfers,
        savingsFlows: money.savingsFlows,
        wallets: money.wallets.map((w) => ({ id: w.id, name: w.name, balance: w.balance, savings: w.type === 'Savings Account' })),
        debts,
        checks: money.checks,
        income,
        plannedLeft: loading || failed ? 0 : plannedSpendingLeft(money.budgetOf(month).items),
        goal: goal ?? null,
        investments: inv.investments,
      },
    };
  }, [preview, now, money, plans, plansLoading, debts, debtsLoading, debtsFailed, inv]);
}
