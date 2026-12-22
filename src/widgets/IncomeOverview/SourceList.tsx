'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { amount, incomeHref, type IncomeRow } from '@/src/entities/Money';
import { IncomeRing } from './IncomeRing';
import styles from './IncomeOverview.module.css';

/** Every source of the month's money: what came in, what it is planned for and what is left to plan. */
export function SourceList({ rows, month, canPlan, empty }: { rows: IncomeRow[]; month: string | null; canPlan: boolean; empty: ReactNode }) {
  if (!rows.length) return <div className={styles.muted}>{empty}</div>;
  return (
    <>
      <div className={styles.heads} aria-hidden>
        <span>Income</span>
        <span>Came in</span>
        <span>Planned</span>
        <span>Not planned yet</span>
      </div>
      <ul>
        {rows.map((r) => {
          const href = incomeHref(r.id, r.kind === 'loan' && !r.counted && !r.forecast && r.due ? `${r.due.getFullYear()}-${String(r.due.getMonth() + 1).padStart(2, '0')}` : month);
          const planHref = `${href}${href.includes('?') ? '&' : '?'}plan=1`;
          const left = r.free > 0.5;
          return (
            <li key={r.id} className={styles.source}>
              <IncomeRing percent={r.percent} />
              <span className={styles.sourceText}>
                <Link href={href} className={styles.sourceName}>
                  {r.name}
                </Link>
                <span className={styles.status}>{r.status}</span>
                <span className={styles.muted}>{r.note}</span>
              </span>
              <span className={styles.came}>
                <span className={styles.strong}>{amount(r.forecast ? r.expected : r.received)}</span>
                <span className={styles.muted}>{r.forecast ? 'if it comes' : `of ${amount(Math.max(r.expected, r.received))}`}</span>
              </span>
              <span className={styles.planned}>{amount(r.planned)}</span>
              <span className={styles.free}>
                {!left ? (
                  <span className={styles.muted}>{r.free < -0.5 ? `${amount(-r.free)} too much` : 'All planned'}</span>
                ) : r.planned > 0.5 || !canPlan ? (
                  <span className={styles.toPlan}>
                    {amount(r.free)}
                    <span className={styles.phoneWord}> to plan</span>
                  </span>
                ) : (
                  <Link href={planHref} className={styles.planIt} aria-label={`Plan ${r.name}`}>
                    Plan it
                  </Link>
                )}
              </span>
              <ChevronRight size={18} aria-hidden className={styles.chevron} />
            </li>
          );
        })}
      </ul>
    </>
  );
}
