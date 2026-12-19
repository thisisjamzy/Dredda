import Link from 'next/link';
import { Amount, fcfa, type Slice } from '@/src/entities/Money';
import { PieChart } from '@/src/shared/ui';
import styles from './HomeSections.module.css';

const COLORS = ['var(--color-part-1)', 'var(--color-part-2)', 'var(--color-part-3)', 'var(--color-part-4)'];
const KEYS = [styles.part1, styles.part2, styles.part3, styles.part4];

/** This month's spending by basket, as a pie with its key. */
export function WhereItWent({ total, slices, monthName }: { total: number; slices: Slice[]; monthName: string }) {
  return (
    <section aria-labelledby="spent-title">
      <div className={styles.sectionHead}>
        <div>
          <h2 id="spent-title" className={styles.h2}>
            Where it went
          </h2>
          <p className={`${styles.muted} ${styles.wideBlock}`}>
            {fcfa(total)} spent in {monthName}
          </p>
        </div>
        <Link href="/analytics" className={styles.headLink}>
          Analytics
        </Link>
      </div>
      {slices.length === 0 ? (
        <p className={styles.empty}>Nothing spent in {monthName} yet.</p>
      ) : (
        <div className={styles.spend}>
          <PieChart values={slices.map((s) => s.amount)} colors={COLORS} label={`Spending in ${monthName} by basket`} className={styles.pie} />
          <ul className={styles.legend}>
            {slices.map((s, i) => (
              <li key={s.key}>
                <span className={`${styles.key} ${KEYS[i % KEYS.length]}`} />
                <span className={styles.legendName}>{s.name}</span>
                <Amount value={s.amount} className={styles.figureValue} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
