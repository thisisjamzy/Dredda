'use client';

import { useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { incomePlan, monthChoices, monthWord, useBudget, type BudgetFigure } from '@/src/entities/Money';
import { BudgetCard, Figures, IncomeRows, MonthPicker } from '@/src/widgets/BudgetMonth';
import { PageHead, plainChoices } from './parts';
import styles from './Pages.module.css';

/** Income plan (design page Budget, section 6): what each income pays for. */
export function IncomePlanScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const data = useBudget(params.get('month'));
  const { now, month } = data;
  const current = monthKeyOf(now);
  const view = useMemo(() => incomePlan(data.budget, data.totals, data.dates, data.walletName), [data]);
  const over = view.notPlanned < -0.5;
  const figures: BudgetFigure[] = [
    { key: 'given', icon: 'every', label: 'Given a job', value: view.given, sub: 'Planned in baskets', href: '/baskets' },
    over
      ? { key: 'over', icon: 'over', label: 'Over by', value: -view.notPlanned, sub: 'More than you expect', href: null }
      : { key: 'free', icon: 'notPlanned', label: 'Not planned yet', value: view.notPlanned, sub: view.notPlanned > 0.5 && month >= current ? 'Plan it' : 'In no basket', href: view.notPlanned > 0.5 && month >= current ? `/budget?month=${month}&plan=1` : null },
  ];
  return (
    <div className={`container ${styles.page}`}>
      <PageHead title="Income plan" sub={`What each income pays for in ${monthWord(month)}`} back={month === current ? '/budget' : `/budget?month=${month}`} backLabel="Back to Budget" />
      {data.loading ? (
        <div className={styles.loading} aria-label="Loading the income plan" />
      ) : (
        <div className={styles.columns}>
          <div className={`${styles.side} ${styles.sideRow}`}>
            <BudgetCard
              card={{
                tone: 'brand',
                label: 'Money you expect',
                figure: view.expected,
                rows: [
                  { label: 'Already in', value: view.received },
                  { label: 'Still to come', value: view.toCome },
                ],
                line: null,
                share: null,
              }}
              picker={<MonthPicker month={month} choices={plainChoices(monthChoices(now, data.txs), now)} onChoose={(m) => router.replace(m === current ? '/budget/income' : `/budget/income?month=${m}`, { scroll: false })} />}
            />
            <Figures figures={figures} />
          </div>
          <div className={styles.main}>{view.rows.length ? <IncomeRows view={view} href={(id) => `/budget/income/${encodeURIComponent(id)}${month === current ? '' : `?month=${month}`}`} /> : <p className={styles.muted}>No income is expected in {monthWord(month)}. Add a basket for money coming in.</p>}</div>
        </div>
      )}
    </div>
  );
}
