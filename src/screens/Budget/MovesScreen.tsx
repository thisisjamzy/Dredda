'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { amount, monthChoices, monthWord, movesView, useBudget, walletPlan, type MovePair } from '@/src/entities/Money';
import { OtherWayDialog, RecordMoveDialog, useDone } from '@/src/features/BudgetPlan';
import { BudgetCard, MonthPicker, MovePairs, WalletNeeds } from '@/src/widgets/BudgetMonth';
import { PageHead, plainChoices } from './parts';
import styles from './Pages.module.css';

/** Money to move (design page Budget, section 7): between your wallets in a month. */
export function MovesScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const data = useBudget(params.get('month'));
  const { now, month } = data;
  const current = monthKeyOf(now);
  const view = useMemo(() => movesView(data), [data]);
  // Every wallet's needs: the one place money moves are planned (James, 27 December 2026).
  const plan = useMemo(() => walletPlan(data), [data]);
  const { done, toast } = useDone();
  const [open, setOpen] = useState<{ pair: MovePair; as: 'record' | 'other' } | null>(null);
  // Budget's "Move" opens the form for its pair straight away.
  const asked = view.pairs.find((p) => p.key === params.get('record') && p.left > 0.5);
  const shown = open ?? (asked && !data.loading ? { pair: asked, as: 'record' as const } : null);
  const close = () => {
    setOpen(null);
    if (params.get('record')) router.replace('/budget/moves', { scroll: false });
  };
  return (
    <div className={`container ${styles.page}`}>
      <PageHead title="Money to move" sub={plan.when === 'ahead' ? `What to move when ${monthWord(month)} starts` : `Between your wallets in ${monthWord(month)}`} back={month === current ? '/budget' : `/budget?month=${month}`} backLabel="Back to Budget" />
      {data.loading ? (
        <div className={styles.loading} aria-label="Loading money to move" />
      ) : (
        <div className={styles.columns}>
          <div className={styles.side}>
            <BudgetCard
              card={{
                tone: 'brand',
                label: 'Still to move',
                figure: view.stillToMove,
                rows: [
                  { label: 'Moved', value: view.moved },
                  { label: 'Pairs of wallets', value: view.pairs.length },
                ],
                line: null,
                share: null,
              }}
              picker={<MonthPicker month={month} choices={plainChoices(monthChoices(now, data.txs), now)} onChoose={(m) => router.replace(m === current ? '/budget/moves' : `/budget/moves?month=${m}`, { scroll: false })} />}
            />
          </div>
          <div className={styles.main}>
            {view.pairs.length ? (
              <MovePairs pairs={view.pairs} canRecord={month <= current} onRecord={(pair) => setOpen({ pair, as: 'record' })} onOther={(pair) => setOpen({ pair, as: 'other' })} />
            ) : (
              <p className={styles.muted}>Nothing to move in {monthWord(month)}. Every wallet covers its own payments.</p>
            )}
            {plan.uncovered > 0.5 && (
              <p className={styles.muted}>
                {amount(plan.uncovered)} is still short, and no wallet has that much to spare{plan.when === 'ahead' ? ' from the income planned' : ''}. Plan less from these wallets, or plan more income into them.
              </p>
            )}
            <WalletNeeds wallets={plan.wallets} ahead={plan.when === 'ahead'} monthLabel={monthWord(month)} />
          </div>
        </div>
      )}
      {shown?.as === 'record' && <RecordMoveDialog key={shown.pair.key} onClose={close} pair={shown.pair} month={month} now={now} onOther={() => setOpen({ pair: shown.pair, as: 'other' })} onDone={done} />}
      {shown?.as === 'other' && <OtherWayDialog onClose={close} pair={shown.pair} month={month} onDone={done} />}
      {toast}
    </div>
  );
}
