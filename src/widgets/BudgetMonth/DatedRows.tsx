import Link from 'next/link';
import { amount, type DatedList } from '@/src/entities/Money';
import styles from './BudgetMonth.module.css';

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Coming up (this month and ahead) or the biggest surprises (a past month). */
export function DatedRows({ list, empty }: { list: DatedList; empty: string }) {
  return (
    <section className={styles.section} aria-labelledby="dated-rows">
      <div className={styles.sectionHead}>
        <h2 id="dated-rows" className={styles.h2}>
          {list.title}
        </h2>
        {list.seeAll && list.rows.length > 0 && (
          <Link href={list.seeAll} className={styles.seeAll}>
            See all
          </Link>
        )}
      </div>
      {list.rows.length === 0 ? (
        <p className={styles.muted}>{empty}</p>
      ) : (
        <ul className={styles.rows}>
          {list.rows.map((r) => (
            <li key={r.key} className={styles.row}>
              <span className={styles.tile} aria-hidden>
                <span className={styles.tileDay}>{r.date.getDate()}</span>
                <span className={styles.tileWord}>{WEEKDAY[r.date.getDay()]}</span>
              </span>
              <span className={styles.rowText}>
                <span className={styles.rowName}>{r.name}</span>
                <span className={styles.rowDetail}>{r.detail}</span>
              </span>
              <span className={styles.rowAmount}>
                {r.income ? '+' : ''}
                {amount(r.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
