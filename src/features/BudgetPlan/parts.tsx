'use client';

import type { LucideIcon } from 'lucide-react';
import { amount as group, typedAmount } from '@/src/entities/Money';
import styles from './BudgetPlan.module.css';

/** A name and a note, with an amount to type on the right. */
export function AmountRow({ icon: Icon, name, note, value, onChange, lit = false }: { icon?: LucideIcon; name: string; note: string; value: string; onChange: (digits: string) => void; lit?: boolean }) {
  const n = Number(value);
  return (
    <li className={styles.row}>
      {Icon && (
        <span className={styles.rowIcon} aria-hidden>
          <Icon size={20} />
        </span>
      )}
      <span className={styles.rowText}>
        <span className={styles.rowName}>{name}</span>
        <span className={styles.rowNote}>{note}</span>
      </span>
      <input
        className={`${styles.input} ${lit && n > 0 ? styles.inputOn : ''}`}
        inputMode="numeric"
        autoComplete="off"
        placeholder="0"
        aria-label={`Amount for ${name}`}
        value={value && Number.isInteger(n) ? group(n) : value}
        onChange={(e) => onChange(typedAmount(e.target.value))}
      />
    </li>
  );
}

export { Actions, Sums, type Done } from '@/src/entities/Money';
