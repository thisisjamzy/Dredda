'use client';

import type { ReactNode } from 'react';
import { Button } from '@/src/shared/ui';
import { amount as group } from '../model/format';
import styles from './FormParts.module.css';

/** Lines that add up, the last one strong. */
export function Sums({ lines }: { lines: [label: string, value: number | string][] }) {
  return (
    <dl className={styles.sums}>
      {lines.map(([label, value], i) => (
        <div key={label} className={i === lines.length - 1 ? styles.strong : undefined}>
          <dt>{label}</dt>
          <dd>{typeof value === 'number' ? group(value) : value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What went wrong, then Cancel and the action. */
export function Actions({ onCancel, onSave, busy, error, disabled = false, cancel = 'Cancel', children }: { onCancel: () => void; onSave: () => void; busy: boolean; error: string | null; disabled?: boolean; cancel?: string; children: ReactNode }) {
  return (
    <>
      {error && (
        <p className={styles.problem} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          {cancel}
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
