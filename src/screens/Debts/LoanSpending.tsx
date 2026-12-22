'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { debtFundingKey } from '@/src/core/shared/budget/funding';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { amount, incomeHref, incomePage, plannedSpends, useBudget, type DebtSource } from '@/src/entities/Money';
import { Spending } from '@/src/widgets/IncomeOverview';
import styles from './LoanSpending.module.css';

/** What a loan was planned to pay for, against what has been paid: the same
 *  block as its income page, in the month it came in, as Dreda's loan page.
 *  Nothing for a loan that was never planned from. */
export function LoanSpending({ debt }: { debt: DebtSource }) {
  const router = useRouter();
  const month = monthKeyOf(debt.startDate);
  const { budget, entries, wallets, now, loading } = useBudget(month);
  const lineId = debtFundingKey(debt.id);
  const view = useMemo(() => (loading ? null : incomePage(lineId, { month, now, budget, entries, wallets, fmt: amount })), [loading, lineId, month, now, budget, entries, wallets]);
  if (!view || view.uses.length === 0) return null;
  const current = monthKeyOf(now);
  const href = incomeHref(lineId, month === current ? null : month);
  return (
    <div className={styles.block}>
      <Spending
        uses={plannedSpends({ uses: view.uses, payments: view.payments, budget, ended: month < current })}
        others={view.payments.filter((p) => !p.asPlanned)}
        notPlanned={view.notPlanned}
        spentOffPlan={view.spentOffPlan}
        query={month === current ? '' : `?month=${month}`}
        onPlan={month >= current ? () => router.push(`${href}${href.includes('?') ? '&' : '?'}plan=1`) : null}
      />
      <Link href={href} className={styles.link}>
        Open its income page
      </Link>
    </div>
  );
}
