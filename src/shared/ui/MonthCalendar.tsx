'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PressButton } from './PressButton';
import { monthGrid, WEEKDAYS, WEEKDAY_NAMES } from '@/src/shared/lib/monthGrid';
import styles from './MonthCalendar.module.css';

export type CalendarMark = 'due' | 'paid';

type Props = {
  year: number;
  month: number;
  today: Date;
  marks: Map<number, CalendarMark>;
  onMonth: (delta: number) => void;
};

/** A real month grid, Monday first, with a dot under days that have
 *  payments: red while one is still due, grey once all are paid. */
export function MonthCalendar({ year, month, today, marks, onMonth }: Props) {
  const title = new Date(year, month, 1).toLocaleString('en-GB', { month: 'long', year: 'numeric' });
  return (
    <div className={styles.calendar}>
      <div className={styles.head}>
        <p className={styles.title} aria-live="polite">
          {title}
        </p>
        <div className={styles.arrows}>
          <PressButton className={styles.arrow} aria-label="Previous month" onClick={() => onMonth(-1)}>
            <ChevronLeft size={20} aria-hidden />
          </PressButton>
          <PressButton className={styles.arrow} aria-label="Next month" onClick={() => onMonth(1)}>
            <ChevronRight size={20} aria-hidden />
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
          {monthGrid(year, month).map((week, w) => (
            <tr key={w}>
              {week.map(({ date, inMonth }) => {
                const isToday = date.toDateString() === today.toDateString();
                const mark = inMonth ? marks.get(date.getDate()) : undefined;
                return (
                  <td key={date.toISOString()} className={inMonth ? '' : styles.outside}>
                    <span className={`${styles.day} ${isToday ? styles.today : ''}`} aria-current={isToday ? 'date' : undefined}>
                      {date.getDate()}
                    </span>
                    <span className={`${styles.dot} ${mark ? styles[mark] : ''}`} aria-label={mark === 'due' ? 'Payment due' : mark === 'paid' ? 'Paid' : undefined} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.key}>
        <span className={`${styles.dot} ${styles.due}`} /> Due <span className={`${styles.dot} ${styles.paid}`} /> Paid
      </p>
    </div>
  );
}

