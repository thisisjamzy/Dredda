import Link from 'next/link';
import { ArrowLeftRight } from 'lucide-react';
import { amount, dayWord, type MoveRow } from '@/src/entities/Money';
import { PressLink } from '@/src/shared/ui';
import styles from './BudgetMonth.module.css';

/** Money that has to go from one wallet to another so every payment is covered. */
export function MoneyToMove({ moves, seeAll }: { moves: MoveRow[]; seeAll: string | null }) {
  if (moves.length === 0) return null;
  return (
    <section className={styles.section} aria-labelledby="money-to-move">
      <div className={styles.sectionHead}>
        <h2 id="money-to-move" className={styles.h2}>
          Money to move
        </h2>
        {seeAll && (
          <Link href={seeAll} className={styles.seeAll}>
            See all
          </Link>
        )}
      </div>
      <ul className={styles.rows}>
        {moves.map((m) => (
          <li key={m.key} className={styles.row}>
            <span className={styles.moveIcon} aria-hidden>
              <ArrowLeftRight size={18} />
            </span>
            <span className={styles.rowText} title={m.forWhat}>
              <span className={styles.rowName}>To {m.toName}</span>
              <span className={styles.rowDetail}>
                {m.by ? `By ${dayWord(m.by)}, ` : ''}from {m.fromName}
              </span>
            </span>
            <span className={styles.rowEnd}>
              <span className={styles.rowAmount}>{amount(m.amount)}</span>
              {m.href && (
                <PressLink href={m.href} className={styles.rowLink} aria-label={`Move ${amount(m.amount)} to ${m.toName}, ${m.forWhat}`}>
                  Move
                </PressLink>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
