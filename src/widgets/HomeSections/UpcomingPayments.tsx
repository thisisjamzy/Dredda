import Link from 'next/link';
import { Amount, fcfa, type Payment } from '@/src/entities/Money';
import styles from './HomeSections.module.css';

type Props = { payments: Payment[]; total: number; monthName: string; walletName: (id: string | null) => string };

/** The next five payments, soonest first, and what is due in all. */
export function UpcomingPayments({ payments, total, monthName, walletName }: Props) {
  return (
    <section aria-labelledby="upcoming-title" className={styles.upcoming}>
      <div className={styles.sectionHead}>
        <h2 id="upcoming-title" className={styles.h2}>
          Upcoming payments
        </h2>
        <Link href="/payments" className={styles.headLink}>
          See all
        </Link>
      </div>
      {payments.length === 0 ? (
        <p className={styles.empty}>No payments left in {monthName}.</p>
      ) : (
        <ul className={styles.payList}>
          {payments.slice(0, 5).map((p) => {
            const from = walletName(p.accountId);
            return (
              <li key={p.key}>
                <span className={styles.dateBox}>
                  <span className={styles.dateDay}>{p.due.getDate()}</span>
                  <span className={styles.dateWeek}>{p.due.toLocaleString('en-GB', { weekday: 'short' })}</span>
                </span>
                <span className={styles.txText}>
                  <span className={styles.figureName}>{p.name}</span>
                  {from && <span className={styles.figureNote}>From {from}</span>}
                </span>
                <Amount value={p.amount} className={styles.figureValue} />
              </li>
            );
          })}
        </ul>
      )}
      <p className={styles.totalDue}>
        <span className={styles.muted}>Total due in {monthName}</span>
        <span className={styles.figureName}>{fcfa(total)}</span>
      </p>
    </section>
  );
}
