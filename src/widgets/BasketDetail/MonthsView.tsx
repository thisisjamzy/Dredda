'use client';

// Skipped items stay in sight, and every item can be seen across months
// (James, 26 December 2026).

import type { ReactNode } from 'react';
import { amount, MARK_WORD, type EveryItemRow, type SkippedItem } from '@/src/entities/Money';
import { shortMonth } from '@/src/shared/lib/dates';
import { PressButton } from '@/src/shared/ui';
import styles from './BasketDetail.module.css';

const monthDate = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1);

/** "Skipped in December", under the month's items: each with Bring back. */
export function SkippedItems({ items, monthLabel, onOpen, onBringBack }: { items: SkippedItem[]; monthLabel: string; onOpen: (itemId: string) => void; onBringBack: ((s: SkippedItem) => void) | null }) {
  if (items.length === 0) return null;
  return (
    <section className={styles.items} aria-labelledby="skipped-title">
      <div className={styles.itemsHead}>
        <h2 id="skipped-title" className={styles.h2}>
          Skipped in {monthLabel}
        </h2>
      </div>
      <ul className={styles.rows}>
        {items.map((s) => (
          <li key={s.itemId} className={`${styles.row} ${styles.rowSkipped}`}>
            <span className={styles.tile} aria-hidden>
              <span className={styles.tileWord}>Skip</span>
            </span>
            <PressButton className={`${styles.rowText} ${styles.rowOpen}`} aria-label={`Open ${s.name}`} onClick={() => onOpen(s.itemId)}>
              <span className={styles.rowName}>{s.name}</span>
              <span className={styles.rowDetail}>Not planned in {monthLabel}</span>
            </PressButton>
            <span className={`${styles.rowAmount} ${styles.rowAmountDone}`}>{amount(s.usual)}</span>
            {onBringBack && (
              <PressButton className={styles.action} onClick={() => onBringBack(s)}>
                Bring back
              </PressButton>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Every item the basket has, and how each stood month by month. */
export function EveryItem({ rows, current, onOpen, tools }: { rows: EveryItemRow[]; current: string; onOpen: (itemId: string) => void; tools?: ReactNode }) {
  return (
    <section className={styles.items} aria-labelledby="every-title">
      <div className={styles.itemsHead}>
        <h2 id="every-title" className={styles.h2}>
          Every item
        </h2>
        {tools && <div className={styles.tools}>{tools}</div>}
      </div>
      {rows.length === 0 ? (
        <p className={styles.everyNote}>No items yet.</p>
      ) : (
        <ul className={styles.rows}>
          {rows.map((r) => (
            <li key={r.itemId} className={styles.everyRow}>
              <PressButton className={`${styles.rowText} ${styles.rowOpen}`} aria-label={`Open ${r.name}`} onClick={() => onOpen(r.itemId)}>
                <span className={styles.rowName}>{r.name}</span>
                <span className={styles.rowDetail}>{r.stopped ? 'Stopped' : amount(r.amount)}</span>
              </PressButton>
              <ol className={styles.marks} aria-label={`${r.name} by month`}>
                {r.marks.map((m) => (
                  <li key={m.month} className={`${styles.mark} ${styles[`mark_${m.mark}`] ?? ''} ${m.month === current ? styles.markHere : ''}`} title={`${MARK_WORD[m.mark]}${m.mark === 'none' ? '' : `, ${amount(m.amount)}`}`}>
                    <span className={styles.markMonth}>{shortMonth(monthDate(m.month))}</span>
                    <span className={styles.markWord}>{MARK_WORD[m.mark]}</span>
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && <p className={styles.everyNote}>Open an item to bring it back, change one month&apos;s amount, change it from a month on, or fix its name everywhere.</p>}
    </section>
  );
}
