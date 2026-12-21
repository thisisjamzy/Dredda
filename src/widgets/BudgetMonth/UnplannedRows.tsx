import type { ReactNode } from 'react';
import Link from 'next/link';
import { amount, type BudgetTx } from '@/src/entities/Money';
import { dayMonthYear } from '@/src/shared/lib/dates';
import styles from './Unplanned.module.css';

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type Props = {
  rows: BudgetTx[];
  walletName: (id: string | null) => string;
  categoryName: (id: string | null) => string;
  tools: ReactNode;
  chips: ReactNode;
  empty: ReactNode;
};

/** "What it was": every unplanned expense, each opening its transaction. */
export function UnplannedRows({ rows, walletName, categoryName, tools, chips, empty }: Props) {
  return (
    <section className={styles.section} aria-labelledby="what-it-was">
      <div className={styles.head}>
        <h2 id="what-it-was" className={styles.h2}>
          What it was
        </h2>
        {tools}
      </div>
      {chips}
      {rows.length === 0 ? (
        empty
      ) : (
        <ul>
          {rows.map((t) => {
            const category = categoryName(t.categoryId);
            return (
              <li key={t.id}>
                <Link href={`/transactions/${encodeURIComponent(t.id)}`} className={styles.row} aria-label={`${t.name}, ${amount(t.amount)} FCFA, ${dayMonthYear(t.date)}`}>
                  <span className={styles.tile}>
                    <span className={styles.tileDay}>{t.date.getDate()}</span>
                    <span className={styles.tileWord}>{WEEKDAY[t.date.getDay()]}</span>
                  </span>
                  <span className={styles.rowBody}>
                    <span className={styles.rowText}>
                      <span className={styles.rowName}>
                        {t.name}
                        {t.emergency && (
                          <span className={styles.asterisk} aria-label=", an emergency">
                            *
                          </span>
                        )}
                      </span>
                      <span className={styles.rowDetail}>
                        {category && <span className={styles.category}>{category}, </span>}
                        {walletName(t.walletId)}
                      </span>
                    </span>
                    <span className={styles.rowAmount}>{amount(t.amount)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {rows.some((t) => t.emergency) && (
        <p className={styles.key}>
          <span className={styles.asterisk}>*</span> An emergency
        </p>
      )}
    </section>
  );
}
