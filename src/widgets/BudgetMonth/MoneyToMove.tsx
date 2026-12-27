import Link from 'next/link';
import { ArrowLeftRight, ChevronRight } from 'lucide-react';
import { amount, type MoveRow } from '@/src/entities/Money';
import styles from './BudgetMonth.module.css';

/** One figure for the month's moves, opening Money to move, the one place
 *  they are planned and recorded (James, 27 December 2026). */
export function MoneyToMove({ moves, seeAll }: { moves: MoveRow[]; seeAll: string | null }) {
  if (moves.length === 0 || !seeAll) return null;
  const total = moves.reduce((t, m) => t + m.amount, 0);
  const wallets = new Set(moves.map((m) => m.toName)).size;
  return (
    <section aria-labelledby="money-to-move">
      <Link href={seeAll} className={styles.moveCard}>
        <span className={styles.moveIcon} aria-hidden>
          <ArrowLeftRight size={18} />
        </span>
        <span className={styles.rowText}>
          <span id="money-to-move" className={styles.rowName}>
            {amount(total)} to move before your bills
          </span>
          <span className={styles.rowDetail}>
            Into {wallets} {wallets === 1 ? 'wallet' : 'wallets'}, in {moves.length} {moves.length === 1 ? 'move' : 'moves'}
          </span>
        </span>
        <ChevronRight size={18} aria-hidden />
      </Link>
    </section>
  );
}
