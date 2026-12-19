import Link from 'next/link';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, PiggyBank } from 'lucide-react';
import { Amount, type RecentRow } from '@/src/entities/Money';
import styles from './HomeSections.module.css';

function Icon({ row }: { row: RecentRow }) {
  const Glyph = row.kind === 'income' ? ArrowDownLeft : row.kind === 'transfer' ? ArrowLeftRight : row.kind === 'savings' ? PiggyBank : ArrowUpRight;
  return (
    <span className={`${styles.txIcon} ${row.plan === 'Unplanned' ? styles.txIconUnplanned : ''}`}>
      <Glyph size={18} aria-hidden />
    </span>
  );
}

const day = (d: Date) => `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })} ${d.getFullYear()}`;
const time = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });

function Pill({ plan }: { plan: RecentRow['plan'] }) {
  if (!plan) return null;
  return <span className={`${styles.pill} ${plan === 'Unplanned' ? styles.pillUnplanned : ''}`}>{plan}</span>;
}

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
        <>
          <table className={styles.txTable}>
            <thead>
              <tr>
                <th scope="col">Basket item</th>
                <th scope="col">Basket and category</th>
                <th scope="col">In the budget?</th>
                <th scope="col">Wallet</th>
                <th scope="col" className={styles.right}>
                  Amount and date
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={r.href} className={styles.txMain}>
                      <Icon row={r} />
                      <span>
                        <span className={styles.figureName}>{r.title}</span>
                        <span className={styles.figureNote}>{r.note}</span>
                      </span>
                    </Link>
                  </td>
                  <td>
                    <span className={styles.cellMain}>{r.basket}</span>
                    <span className={styles.figureNote}>{r.category}</span>
                  </td>
                  <td>
                    <Pill plan={r.plan} />
                  </td>
                  <td className={styles.muted}>{r.wallet}</td>
                  <td className={styles.right}>
                    <Amount value={Math.abs(r.amount)} signed={r.amount > 0} className={styles.txAmount} />
                    <span className={styles.figureNote}>
                      {day(r.date)}, {time(r.date)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className={styles.txList}>
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={r.href} className={styles.txItem}>
                  <Icon row={r} />
                  <span className={styles.txText}>
                    <span className={styles.figureName}>{r.title}</span>
                    {r.note && <span className={styles.figureNote}>{r.note}</span>}
                    <span className={styles.txMeta}>
                      {[r.basket, r.category].filter(Boolean).join(', ')} <Pill plan={r.plan} />
                    </span>
                  </span>
                  <span className={styles.txRight}>
                    <Amount value={Math.abs(r.amount)} signed={r.amount > 0} className={styles.txAmount} />
                    <span className={styles.figureNote}>{day(r.date)}</span>
                    <span className={styles.figureNote}>{time(r.date)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
