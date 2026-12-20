import { ChevronRight, CircleAlert } from 'lucide-react';
import { Amount } from '@/src/entities/Money';
import { PressLink } from '@/src/shared/ui';
import styles from './HomeSections.module.css';

/** Phone only: money a balance check found missing, as one row under the
 *  next bill. Nothing when every franc is explained. */
export function UnaccountedFor({ value }: { value: number }) {
  if (value <= 0) return null;
  return (
    <PressLink href="/settings/balance-check" className={styles.nextBill}>
      <span className={`${styles.iconCircle} ${styles.iconPlain}`}>
        <CircleAlert size={20} aria-hidden />
      </span>
      <span className={styles.nextBillText}>
        <span className={styles.figureName}>
          <Amount value={value} /> unaccounted for
        </span>
        <span className={styles.figureNote}>Found in your last balance check</span>
      </span>
      <ChevronRight size={20} aria-hidden />
    </PressLink>
  );
}
