'use client';

// The Income pages' data: Budget's month, with every loan and investment
// beside it, and one income's whole history.

import { useMemo } from 'react';
import { query, where } from 'firebase/firestore';
import { debtIdOfKey, isDebtKey } from '@/src/core/shared/budget/funding';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { monthTotals } from '@/src/core/shared/budget/monthTotals';
import { investmentIdOfKey, investmentLineKey, withOtherIncome } from '@/src/core/shared/budget/otherIncome';
import { toDisplay } from '@/src/core/shared/firestore/currency';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { useAccounts, useCurrencyContext } from '@/src/core/shared/firestore/queries';
import { transactionsRef } from '@/src/core/shared/firestore/refs';
import { countsInFigures, type FirestoreTransaction } from '@/src/core/shared/firestore/types';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import type { DebtSource } from '../model/debts';
import { incomeHub, type IncomeHub, type IncomeReceipt } from '../model/incomeHub';
import { returnsIn, type InvestmentSource } from '../model/investments';
import { SAMPLE_BUDGET_TXS } from './sampleBudget';
import { SAMPLE_PLANNED_LOAN } from './sampleDebts';
import { useBudget, type BudgetData } from './useBudget';
import { useDebts } from './useDebts';
import { useInvestments } from './useInvestments';

export interface IncomeData extends BudgetData {
  failed: boolean;
  hub: IncomeHub;
  debts: DebtSource[];
  investments: InvestmentSource[];
}

/** `show` is an investment's own page: its returns are in the month even with nothing planned from them. */
export function useIncome(month: string | null, show: string | null = null): IncomeData {
  const preview = usePreview();
  const data = useBudget(month);
  const debts = useDebts();
  const invest = useInvestments();
  return useMemo((): IncomeData => {
    const all = preview ? [...debts.debts, SAMPLE_PLANNED_LOAN] : debts.debts;
    const hub = incomeHub({ month: data.month, now: data.now, budget: data.budget, totals: data.totals, dates: data.dates, investments: invest.investments, debts: all, forecasts: data.forecasts, walletName: data.walletName });
    const own = show ? invest.investments.find((i) => i.id === investmentIdOfKey(show)) : undefined;
    const missing = own && !data.budget.items.some((i) => i.itemId === show);
    // The sample keeps an investment's returns with the investment only.
    const sampled = preview && own ? own.entries.filter((e) => e.part === 'return' && monthKeyOf(e.date) === data.month) : [];
    const entries = sampled.length
      ? { ...data.entries, transactions: [...data.entries.transactions, ...sampled.map((e) => ({ id: e.id, type: 'Income', direction: 'Inflow' as const, amount: e.amount, date: { toDate: () => e.date }, accountId: e.walletId, description: own!.name, linkedInvestmentId: own!.id, investmentPart: 'return' as const }))] }
      : data.entries;
    const budget = missing
      ? withOtherIncome(
          data.budget,
          entries.transactions.map((t) => ({ ...t, date: t.date.toDate() })),
          [{ id: own.id, name: own.name, every: own.plan?.every ?? 'month', walletId: own.plan?.walletId ?? null, days: returnsIn(own, data.month) }],
          show,
        )
      : data.budget;
    return { ...data, entries, budget, totals: missing ? { ...data.totals, income: monthTotals(budget, data.now).income } : data.totals, hub, debts: all, investments: invest.investments, loading: data.loading || debts.loading || invest.loading, failed: debts.failed || invest.failed };
  }, [preview, data, debts, invest, show]);
}

/** Everything one income ever brought in, newest first. */
export function useIncomeReceipts(id: string, investments: InvestmentSource[]): { receipts: IncomeReceipt[]; loading: boolean } {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const { data: accounts } = useAccounts();
  const { ctx } = useCurrencyContext();
  const invested = investmentIdOfKey(id);
  const debt = isDebtKey(id) ? debtIdOfKey(id) : null;
  const byItem = useFirestoreCollection<FirestoreTransaction>(useMemo(() => (uid && !invested && !debt ? query(transactionsRef(uid), where('bucketItem.itemId', '==', id)) : null), [uid, id, invested, debt]));
  const byLine = useFirestoreCollection<FirestoreTransaction>(
    useMemo(() => (uid && !invested ? (debt ? query(transactionsRef(uid), where('linkedDebtId', '==', debt)) : query(transactionsRef(uid), where('incomeLineId', '==', id))) : null), [uid, id, invested, debt]),
  );
  return useMemo(() => {
    const newest = (list: IncomeReceipt[]) => list.sort((a, b) => b.date.getTime() - a.date.getTime());
    if (invested) {
      const source = investments.find((i) => investmentLineKey(i.id) === id);
      return { loading: false, receipts: newest((source?.entries ?? []).filter((e) => e.part === 'return' && e.amount > 0.004).map((e) => ({ id: e.id, date: e.date, amount: e.amount, walletId: e.walletId, name: e.note || source!.name }))) };
    }
    if (preview) return { loading: false, receipts: newest(SAMPLE_BUDGET_TXS.filter((t) => t.itemId === id && t.type === 'Income').map((t) => ({ id: t.id, date: t.date, amount: t.amount, walletId: t.walletId ?? '', name: t.name }))) };
    const currency = new Map(accounts.map((a) => [a.id, a.currency]));
    const seen = new Map([...byItem.data, ...byLine.data].filter((t) => t.type === 'Income' && countsInFigures(t)).map((t) => [t.id, t]));
    return {
      loading: byItem.loading || byLine.loading,
      receipts: newest([...seen.values()].map((t) => ({ id: t.id, date: t.date.toDate(), amount: toDisplay(ctx, t.amount, currency.get(t.accountId) ?? ctx.base), walletId: t.accountId, name: t.description?.trim() || 'Income' }))),
    };
  }, [preview, invested, id, investments, byItem.data, byItem.loading, byLine.data, byLine.loading, accounts, ctx]);
}
