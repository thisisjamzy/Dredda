import Link from 'next/link';
import { EntryRow, EntryRowHead, entryRowClass, shortMonth, type RecentRow } from '@/src/entities/Money';
import { clockTime } from '@/src/shared/lib/dates';
import styles from './HomeSections.module.css';

const day = (d: Date) => `${d.getDate()} ${shortMonth(d)}`;

/** The latest entries. Web: a table. Tablet and phone: a list. */
export function RecentTransactions({ rows }: { rows: RecentRow[] }) {
  return (
    <section aria-labelledby="recent-title">
      <div className={styles.sectionHead}>
        <h2 id="recent-title" className={styles.h2}>
          Recent transactions
        </h2>
        <Link href="/transactions" className={styles.headLink}>
          See all
        </Link>
      </div>
      <p className={styles.planKey}>
        <span className={`${styles.key} ${styles.keyPlanned}`} /> Planned <span className={`${styles.key} ${styles.keyUnplanned}`} /> Unplanned
      </p>

      {rows.length === 0 ? (
        <p className={styles.empty}>Nothing recorded yet. Entries you add show up here.</p>
      ) : (
        <div className={styles.recent}>
          <EntryRowHead amount="Amount and date" />
          <ul>
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={r.href} className={entryRowClass}>
                  <EntryRow row={r} time={`${day(r.date)}, ${clockTime(r.date)}`} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
