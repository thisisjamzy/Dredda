import { ChevronRight, TrendingUp } from 'lucide-react';
import { Amount, shortDay, type MonthReturn, unit } from '@/src/entities/Money';
import { PressLink } from '@/src/shared/ui';
import styles from './HomeSections.module.css';

/** Phone only: the next investment return to come in, as one row under the next bill. */
export function NextReturn({ item, wallet }: { item: MonthReturn | undefined; wallet: string }) {
  if (!item) return null;
  const what = item.capital ? `${item.name}, money back` : `${item.name} return`;
  return (
    <PressLink href="/payments#coming-in" className={styles.nextBill}>
      <span className={`${styles.iconCircle} ${styles.iconPlain}`}>
        <TrendingUp size={20} aria-hidden />
      </span>
      <span className={styles.nextBillText}>
        <span className={styles.figureName}>
          {what} {item.overdue ? `late since ${shortDay(item.date)}` : `due ${shortDay(item.date)}`}
        </span>
        <span className={styles.figureNote}>
          +<Amount value={item.amount} /> {unit()}{wallet ? ` into ${wallet}` : ''}
        </span>
      </span>
      <ChevronRight size={20} aria-hidden />
    </PressLink>
  );
}
