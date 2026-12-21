'use client';

import { unit } from '../model/format';
import { amount as fmt, signed as fmtSigned } from '../model/format';
import { useHiddenAmounts } from '../model/hiddenAmounts';
import styles from './Amount.module.css';

type Props = {
  value: number;
  /** Show a + on money in. */
  signed?: boolean;
  /** Write FCFA after it, smaller. */
  currency?: boolean;
  className?: string;
};

/** An amount, or dots while amounts are hidden. */
export function Amount({ value, signed = false, currency = false, className }: Props) {
  const [hidden] = useHiddenAmounts();
  if (hidden)
    return (
      <span className={`${styles.amount} ${className ?? ''}`} aria-label="Amount hidden">
        ••••••
      </span>
    );
  return (
    <span className={`${styles.amount} ${className ?? ''}`}>
      {signed ? fmtSigned(value) : fmt(value)}
      {currency && <span className={styles.currency}> {unit()}</span>}
    </span>
  );
}
