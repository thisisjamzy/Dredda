'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PressButton } from './PressButton';
import { monthGrid, WEEKDAYS, WEEKDAY_NAMES } from '@/src/shared/lib/monthGrid';
import styles from './RangeCalendar.module.css';

type Props = {
  from: Date | null;
  to: Date | null;
  /** Days after this can't be picked (nothing has happened yet). */
  max?: Date;
  /** One day, not a range: every tap is the day chosen. */
  single?: boolean;
  /** First tap starts a range (one day), the second ends it. */
  onPick: (from: Date, to: Date | null) => void;
};

const sameDay = (a: Date | null, b: Date) => Boolean(a) && a!.toDateString() === b.toDateString();
const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** A real month grid for choosing a range of days, Monday first. */
export function RangeCalendar({ from, to, max, single = false, onPick }: Props) {
  const anchor = to ?? from ?? max ?? new Date();
  const [shown, setShown] = useState({ year: anchor.getFullYear(), month: anchor.getMonth() });
  const title = new Date(shown.year, shown.month, 1).toLocaleString('en-GB', { month: 'long', year: 'numeric' });
  const move = (delta: number) => setShown(({ year, month }) => ({ year: year + Math.floor((month + delta) / 12), month: (((month + delta) % 12) + 12) % 12 }));
  const last = max ? startOf(max) : null;

  function pick(day: Date) {
    // A date field picks one day: before, a later day was read as the end of
    // a range and the old day came back, so dates could only move earlier
    // (James, 27 December 2026).
    if (single) return onPick(day, null);
    // A finished range of more than one day starts again.
    if (!from || (to && !sameDay(from, to))) return onPick(day, null);
    if (day < from) return onPick(day, from);
    onPick(from, day);
  }

  return (
    <div className={styles.calendar}>
      <div className={styles.head}>
        <p className={styles.title} aria-live="polite">
          {title}
        </p>
        <div className={styles.arrows}>
          <PressButton className={styles.arrow} aria-label="Previous month" onClick={() => move(-1)}>
            <ChevronLeft size={18} aria-hidden />
          </PressButton>
          <PressButton className={styles.arrow} aria-label="Next month" onClick={() => move(1)}>
            <ChevronRight size={18} aria-hidden />
          </PressButton>
        </div>
      </div>
      <table className={styles.grid}>
        <thead>
          <tr>
            {WEEKDAYS.map((d, i) => (
              <th key={i} scope="col" abbr={WEEKDAY_NAMES[i]}>
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(shown.year, shown.month).map((week, w) => (
            <tr key={w}>
              {week.map(({ date, inMonth }) => {
                if (!inMonth) return <td key={date.toISOString()} />;
                const ends = sameDay(from, date) || sameDay(to, date);
                const inside = from && to && date > from && date < to;
                const late = last !== null && date > last;
                return (
                  <td key={date.toISOString()} className={inside || (ends && from && to && !sameDay(from, to)) ? styles.inRange : ''}>
                    <button
                      type="button"
                      className={`${styles.day} ${ends ? styles.end : ''}`}
                      disabled={late}
                      aria-pressed={ends || Boolean(inside)}
                      aria-label={date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                      onClick={() => pick(date)}
                    >
                      {date.getDate()}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
