'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PressButton } from './PressButton';
import styles from './MonthCalendar.module.css';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export type CalendarMark = 'due' | 'paid';

type Props = {
  year: number;
  month: number;
  today: Date;
  marks: Map<number, CalendarMark>;
  onMonth: (delta: number) => void;
};

function monthGrid(year: number, month: number) {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells = Math.ceil((lead + days) / 7) * 7;
  return Array.from({ length: cells }, (_, n) => {
    const date = new Date(year, month, n - lead + 1);
    return { date, inMonth: date.getMonth() === month };
  });
}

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
          {chunk(monthGrid(year, month), 7).map((week, w) => (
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

function chunk<T>(list: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));
}
