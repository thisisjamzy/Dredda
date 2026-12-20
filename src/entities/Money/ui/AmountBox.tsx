'use client';

import { amount as group } from '../model/format';
import { typedAmount } from '../model/entry';
import styles from './ItemFields.module.css';

/** The big amount at the top of a form, with a line under it. */
export function AmountBox({ label = 'Amount', value, onChange, note, problem }: { label?: string; value: string; onChange: (digits: string) => void; note?: string; problem?: string | null }) {
  const n = Number(value);
  return (
    <div className={styles.amountField}>
      <label className={styles.amountBox}>
        <span className={styles.caption}>{label}</span>
        <span className={styles.amountRow}>
          <input className={styles.amount} inputMode="numeric" autoComplete="off" placeholder="0" value={value && Number.isInteger(n) ? group(n) : value} onChange={(e) => onChange(typedAmount(e.target.value))} aria-invalid={Boolean(problem)} />
          <span className={styles.caption}>FCFA</span>
        </span>
        {note && <span className={styles.caption}>{note}</span>}
      </label>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
