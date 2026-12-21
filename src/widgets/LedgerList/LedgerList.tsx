'use client';

import { useRef } from 'react';
import { motion } from 'motion/react';
import { amount, dayTitle, EntryRow, EntryRowHead, entryRowClass, KindKey, listedAmount, signed, type LedgerDay, type LedgerRow, unit } from '@/src/entities/Money';
import { clockTime, dayMonthYear, shortDate } from '@/src/shared/lib/dates';
import { useIsPhone } from '@/src/shared/lib/useIsPhone';
import { staggerStep } from '@/src/shared/motion/tokens';
import { Checkbox } from '@/src/shared/ui';
import styles from './LedgerList.module.css';

type Props = {
  /** Grouped by day; one group with no title when the list is sorted by something else. */
  days: LedgerDay[];
  grouped: boolean;
  now: Date;
  choosing: boolean;
  chosen: Set<string>;
  onToggle: (id: string) => void;
  onOpen: (row: LedgerRow) => void;
  /** Phones start choosing with a long press on a row. */
  onLongPress: (row: LedgerRow) => void;
  /** A wallet's history: what was left in it after each row, in place of the wallet column. */
  left?: Map<string, number>;
  /** Show the date with the time (a list not grouped by day). */
  withDate?: boolean;
  /** The Transactions page: each day's rows in a white card on the off-white page. */
  carded?: boolean;
};

const LONG_PRESS_MS = 500;
/** Rows past this come in without the stagger, so a long list never waits. */
const STAGGERED = 16;

function Row({ row, index, now, choosing, chosen, onToggle, onOpen, onLongPress, left, withDate }: { row: LedgerRow; index: number } & Omit<Props, 'days' | 'grouped' | 'chosen' | 'carded'> & { chosen: boolean }) {
  const isPhone = useIsPhone();
  const timer = useRef<number | null>(null);
  const pressed = useRef(false);
  const amountText = row.kind === 'transfer' ? amount(listedAmount(row)) : signed(row.amount);
  const time = withDate ? `${shortDate(row.date, now)}, ${clockTime(row.date)}` : clockTime(row.date);
  const after = left?.get(row.id);

  const start = () => {
    if (!isPhone || choosing) return;
    pressed.current = false;
    timer.current = window.setTimeout(() => {
      pressed.current = true;
      onLongPress(row);
    }, LONG_PRESS_MS);
  };
  const stop = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };

  return (
    <motion.li
      className={`${styles.row} ${chosen ? styles.rowChosen : ''}`}
      initial={index < STAGGERED ? { opacity: 0, y: 6 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index < STAGGERED ? index * staggerStep : 0 }}
    >
      {choosing && <Checkbox checked={chosen} onChange={() => onToggle(row.id)} label={`Choose ${row.title}, ${amountText}`} className={styles.check} />}
      <button
        type="button"
        className={`${entryRowClass} ${styles.rowButton}`}
        aria-label={`${row.title}, ${amountText} ${unit()}, ${dayMonthYear(row.date)} at ${time}`}
        onPointerDown={start}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onContextMenu={(e) => isPhone && e.preventDefault()}
        onClick={() => {
          if (pressed.current) {
            pressed.current = false;
            return;
          }
          if (choosing) onToggle(row.id);
          else onOpen(row);
        }}
      >
        <EntryRow row={row} time={time} wallet={left ? after === undefined ? '' : <span className={styles.left}><span className={styles.leftWord}>Left </span>{amount(after)}</span> : undefined} />
      </button>
    </motion.li>
  );
}

/** Every transaction, grouped by day with what came in less what went out. */
export function LedgerList({ days, grouped, now, choosing, chosen, onToggle, onOpen, onLongPress, left, withDate = false, carded = false }: Props) {
  let index = 0;
  return (
    <div className={`${styles.list} ${choosing ? styles.choosing : ''} ${carded ? styles.carded : ''}`}>
      <div className={styles.headRow}>
        {choosing && <span className={styles.checkSpace} />}
        <EntryRowHead wallet={left ? 'Left in wallet' : 'Wallet'} amount={withDate ? 'Amount and date' : 'Amount and time'} />
      </div>
      {days.map((day) => (
        <section key={day.key} className={styles.day} aria-label={grouped ? dayTitle(day.date, now) : 'Transactions'}>
          {grouped && (
            <h2 className={styles.dayHead}>
              <span>{dayTitle(day.date, now)}</span>
              <span className={styles.dayNet}>{signed(day.net)} {unit()}</span>
            </h2>
          )}
          <ul className={styles.rows}>
            {day.rows.map((row) => (
              <Row key={row.id} row={row} index={index++} now={now} choosing={choosing} chosen={chosen.has(row.id)} onToggle={onToggle} onOpen={onOpen} onLongPress={onLongPress} left={left} withDate={withDate} />
            ))}
          </ul>
        </section>
      ))}
      {days.some((d) => d.rows.some((r) => r.kind === 'expense')) && <KindKey className={styles.key} />}
    </div>
  );
}
