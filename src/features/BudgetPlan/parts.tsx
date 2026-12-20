'use client';

import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { amount as group, typedAmount } from '@/src/entities/Money';
import { Button } from '@/src/shared/ui';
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

/** Lines that add up, the last one strong. */
export function Sums({ lines }: { lines: [label: string, value: number][] }) {
  return (
    <dl className={styles.sums}>
      {lines.map(([label, value], i) => (
        <div key={label} className={i === lines.length - 1 ? styles.strong : undefined}>
          <dt>{label}</dt>
          <dd>{group(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What went wrong, then Cancel and the action. */
export function Actions({ onCancel, onSave, busy, error, disabled = false, children }: { onCancel: () => void; onSave: () => void; busy: boolean; error: string | null; disabled?: boolean; children: ReactNode }) {
  return (
    <>
      {error && (
        <p className={styles.problem} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={onSave} loading={busy} disabled={disabled}>
          {children}
        </Button>
      </div>
    </>
  );
}

/** What was done, and how to take it back (nothing to take back in the preview). */
export type Done = (message: string, undo?: (uid: string) => Promise<void>) => void;
