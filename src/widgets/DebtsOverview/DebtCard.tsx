'use client';

import type { ReactNode } from 'react';
import { Amount } from '@/src/entities/Money';
import styles from './DebtsOverview.module.css';

/** The card at the top: one figure, a line under it, and two smaller ones. */
export function DebtCard({ label, figure, line, rows, tone = 'brand' }: { label: string; figure: number; line: ReactNode; rows: { label: string; value: number }[]; tone?: 'brand' | 'dark' }) {
  return (
    <section className={`${styles.card} ${tone === 'dark' ? styles.cardDark : ''}`} aria-labelledby="debt-card">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/login/pattern-white.svg" alt="" className={styles.pattern} />
      <h2 id="debt-card" className={styles.cardLabel}>
        {label}
      </h2>
      <div className={styles.cardMain}>
        <p className={styles.cardFigure}>
          <Amount value={figure} currency />
        </p>
        <p className={styles.cardLine}>{line}</p>
      </div>
      <dl className={styles.cardRows}>
        {rows.map((r) => (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd className={styles.pill}>
              <Amount value={r.value} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
