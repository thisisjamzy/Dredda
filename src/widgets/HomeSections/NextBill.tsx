import { CalendarDays, ChevronRight } from 'lucide-react';
import { Amount, shortDay, type Payment, unit } from '@/src/entities/Money';
import { PressLink } from '@/src/shared/ui';
import styles from './HomeSections.module.css';

/** Phone only: the next payment due, as one row. */
export function NextBill({ payment, wallet }: { payment: Payment | undefined; wallet: string }) {
  if (!payment) return null;
  return (
    <PressLink href="/payments" className={styles.nextBill}>
      <span className={styles.iconCircle}>
        <CalendarDays size={20} aria-hidden />
      </span>
      <span className={styles.nextBillText}>
        <span className={styles.figureName}>
          {payment.name} due {shortDay(payment.due)}
        </span>
        <span className={styles.figureNote}>
          <Amount value={payment.amount} /> {unit()}{wallet ? ` from ${wallet}` : ''}
        </span>
      </span>
      <ChevronRight size={20} aria-hidden />
    </PressLink>
  );
}
