'use client';

import { ChevronRight, HandCoins } from 'lucide-react';
import { useMemo } from 'react';
import { amount, ownersOf, debtMonth, debtsAhead, monthWord, useBudget, useDebts } from '@/src/entities/Money';
import { PressLink } from '@/src/shared/ui';
import styles from './DebtMonth.module.css';

/**
 * The Debt repayments basket among the baskets (James, 28 December 2026):
 * this month's repayments and the next one, opening the debt action plan.
 */
export function DebtPlanCard() {
  const data = useBudget(null);
  const debts = useDebts();
  const view = useMemo(() => debtMonth(data.budget.items, debts.debts, data.now, ownersOf(data.items)), [data.budget.items, debts.debts, data.now, data.items]);
  const next = useMemo(() => debtsAhead(debts.debts, data.now).find((d) => d.next.length) ?? null, [debts.debts, data.now]);
  if (data.loading || debts.loading || (view.groups.length === 0 && !next)) return null;
  return (
    <PressLink href={`/baskets/debt-repayments?month=${data.month}&from=baskets`} className={styles.card} aria-label="Debt repayments: the plan">
      <span className={styles.cardIcon} aria-hidden>
        <HandCoins size={20} />
      </span>
      <span className={styles.cardText}>
        <span className={styles.name}>Debt repayments</span>
        <span className={styles.muted}>
          {amount(view.planned)} in {monthWord(data.month)}
          {view.paid > 0.5 ? `, ${amount(view.paid)} paid` : ''}
        </span>
        {next && (
          <span className={styles.muted}>
            Next: {next.name}, {next.next[0].date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, {amount(next.next[0].amount)}
          </span>
        )}
        {view.doubtful > 0.5 && <span className={styles.warn}>{amount(view.doubtful)} of it looks wrong</span>}
      </span>
      <ChevronRight size={18} aria-hidden />
    </PressLink>
  );
}
