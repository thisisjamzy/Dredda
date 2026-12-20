'use client';

import { useMemo, type ReactNode } from 'react';
import { Amount, debtsSummary, debtView, isDebt, plannedSpendingLeft, useDebts, useBudget, useHome, useInvestments, investmentsSummary, investmentView } from '@/src/entities/Money';

/** The figure beside each page in the phone menu, by address. Use it only inside an open menu: it reads the live data. A
 *  page with nothing to say gets no figure. */
export function useMenuFigures(): Record<string, ReactNode> {
  const home = useHome();
  const budget = useBudget(null);
  const debts = useDebts();
  const investments = useInvestments();

  return useMemo(() => {
    const out: Record<string, ReactNode> = {};
    if (!home.loading) {
      const today = home.recent.filter((r) => r.date.toDateString() === home.now.toDateString()).length;
      // Home reads only the latest few, so a full list means at least that many.
      if (today) out['/transactions'] = `${today}${today === home.recent.length ? '+' : ''} today`;
      out['/wallets'] = home.wallets.length;
      if (home.bills.count) out['/payments'] = `${home.bills.count} due`;
    }
    if (!budget.loading) {
      // What the planned spending still has to pay, item by item, as on Analytics.
      const left = plannedSpendingLeft(budget.budget.items);
      if (left > 0.5) out['/budget'] = <><Amount value={left} /> left</>;
      const baskets = budget.buckets.filter((b) => !b.archived).length;
      if (baskets) out['/baskets'] = baskets;
    }
    if (!debts.loading && !debts.failed) {
      const sum = debtsSummary(debts.debts.filter(isDebt).map((d) => debtView(d, debts.now)), debts.now);
      if (sum.figure > 0.5) out['/debts'] = <><Amount value={sum.figure} /> {sum.label === 'Owed to you' ? 'owed to you' : 'to pay'}</>;
    }
    if (!investments.loading && !investments.failed) {
      const left = investmentsSummary(investments.investments.map((i) => investmentView(i, investments.now)), investments.now).figure;
      if (left > 0.5) out['/investments'] = <><Amount value={left} /> to recover</>;
    }
    return out;
  }, [home, budget, debts, investments]);
}
