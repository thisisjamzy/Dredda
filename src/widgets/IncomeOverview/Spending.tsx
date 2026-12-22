'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { amount, shortDay, type IncomePayment, type PlannedSpend } from '@/src/entities/Money';
import { PressButton, Select } from '@/src/shared/ui';
import styles from './IncomeOverview.module.css';

type Part = 'planned' | 'unplanned';
const PARTS: { value: Part; label: string }[] = [
  { value: 'planned', label: 'Planned' },
  { value: 'unplanned', label: 'Unplanned' },
];

type Props = {
  uses: PlannedSpend[];
  others: IncomePayment[];
  planned: number;
  spentOnPlan: number;
  spentOffPlan: number;
  query: string;
  onChangePlan: (() => void) | null;
  /** Under an item's row: a payment that looks like it, or a way to find one. */
  hint?: (use: PlannedSpend) => ReactNode;
  /** Over the planned list: payments to check. */
  notice?: ReactNode;
  emptyPlan: ReactNode;
};

/** Planned against spent, item by item, beside everything else paid from the
 *  income. Side by side from a tablet up; a phone picks one from the drop-down. */
export function Spending({ uses, others, planned, spentOnPlan, spentOffPlan, query, onChangePlan, hint, notice, emptyPlan }: Props) {
  const [part, setPart] = useState<Part>('planned');
  const change = onChangePlan && uses.length > 0 && (
    <PressButton className={styles.link} onClick={onChangePlan}>
      Change plan
    </PressButton>
  );
  return (
    <section aria-label="Spending" className={styles.spending}>
      <div className={styles.phoneHead}>
        <h2 className={styles.h2}>Spending</h2>
        <Select size="sm" label="Planned or unplanned" value={part} options={PARTS} onChange={setPart} />
      </div>
      <div className={`${styles.part} ${part === 'planned' ? '' : styles.phoneHidden}`}>
        <div className={styles.partHead}>
          <div>
            <h3 className={`${styles.h2} ${styles.wideOnly}`}>Planned</h3>
            {uses.length > 0 && (
              <p className={styles.muted}>
                <span className={styles.wideOnly}>
                  {amount(planned)} planned, {amount(spentOnPlan)} spent
                </span>
                <span className={styles.phoneOnly}>
                  {amount(spentOnPlan)} of {amount(planned)} spent
                </span>
              </p>
            )}
          </div>
          {change}
        </div>
        {uses.length === 0 ? (
          <div className={styles.emptyPart}>{emptyPlan}</div>
        ) : (
          <>
            {notice}
            <div className={`${styles.spendRow} ${styles.spendHeads}`} aria-hidden>
              <span>Item</span>
              <span>Planned</span>
              <span>Spent</span>
            </div>
            <ul>
              {uses.map((u) => (
                <li key={u.key}>
                  <Link href={`/budget/${encodeURIComponent(u.bucketId)}/${encodeURIComponent(u.itemId)}${query}`} className={styles.spendRow}>
                    <span className={styles.sourceText}>
                      <span className={styles.strong}>{u.name}</span>
                      <span className={styles.muted}>{u.note}</span>
                    </span>
                    <span className={styles.spendPlanned}>
                      {amount(u.planned)}
                      <span className={styles.phoneWord}> planned</span>
                    </span>
                    <span className={styles.spendSpent}>
                      <span className={styles.strong}>{amount(u.spent)}</span>
                      <span className={u.differs ? styles.differs : styles.muted}>{u.word}</span>
                    </span>
                  </Link>
                  {hint?.(u)}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className={`${styles.part} ${styles.partRight} ${part === 'unplanned' ? '' : styles.phoneHidden}`}>
        <div className={styles.partHead}>
          <div>
            <h3 className={`${styles.h2} ${styles.wideOnly}`}>Unplanned</h3>
            {others.length > 0 && <p className={styles.muted}>{amount(spentOffPlan)} spent outside the plan</p>}
          </div>
        </div>
        {others.length === 0 ? (
          <div className={styles.emptyPart}>
            <p className={styles.strong}>Nothing outside the plan</p>
            <p className={styles.muted}>Anything else you pay from it shows here.</p>
          </div>
        ) : (
          <>
            <div className={`${styles.offRow} ${styles.spendHeads}`} aria-hidden>
              <span>Item</span>
              <span>Spent</span>
            </div>
            <ul>
              {others.map((p) => (
                <li key={p.id}>
                  <Link href={`/transactions/${encodeURIComponent(p.id)}`} className={styles.offRow}>
                    <span className={styles.sourceText}>
                      <span className={styles.strong}>{p.name}</span>
                      <span className={styles.muted}>{shortDay(p.date)}</span>
                    </span>
                    <span className={styles.strong}>{amount(p.amount)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
