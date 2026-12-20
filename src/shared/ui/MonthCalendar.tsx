'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PressButton } from './PressButton';
import { monthGrid, WEEKDAYS, WEEKDAY_NAMES } from '@/src/shared/lib/monthGrid';
import styles from './MonthCalendar.module.css';

export type CalendarMark = 'due' | 'overdue' | 'paid';

const MARK_WORD: Record<CalendarMark, string> = { due: 'payment due', overdue: 'payment overdue', paid: 'paid' };

type Props = {
  year: number;
  month: number;
  today: Date;
  marks: Map<number, CalendarMark>;
  onMonth: (delta: number) => void;
  /** Makes the days buttons. */
  onDay?: (date: Date) => void;
  /** The chosen day: pale red with a red outline. */
  chosen?: Date | null;
  /** Days before this one cannot be chosen. */
  from?: Date;
  /** Show what the dots mean; "overdue" adds the black one. */
  legend?: 'short' | 'overdue' | 'none';
};

/** A real month grid, Monday first, with a dot under days that have
 *  payments: red while one is still due, black when one is overdue, grey
 *  once all are paid. */
export function MonthCalendar({ year, month, today, marks, onMonth, onDay, chosen = null, from, legend = 'short' }: Props) {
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
                const isChosen = inMonth && chosen?.toDateString() === date.toDateString();
                const look = `${styles.day} ${isToday ? styles.today : ''} ${isChosen ? styles.chosen : ''}`;
                return (
                  <td key={date.toISOString()} className={inMonth ? '' : styles.outside}>
                    {onDay && inMonth ? (
                      <PressButton
                        className={look}
                        aria-current={isToday ? 'date' : undefined}
                        aria-pressed={isChosen}
                        aria-label={`${date.getDate()} ${title}${mark ? `, ${MARK_WORD[mark]}` : ''}`}
                        disabled={from ? date < from : false}
                        onClick={() => onDay(date)}
                      >
                        {date.getDate()}
                      </PressButton>
                    ) : (
                      <span className={look} aria-current={isToday ? 'date' : undefined}>
                        {date.getDate()}
                      </span>
                    )}
                    <span className={`${styles.dot} ${mark ? styles[mark] : ''}`} aria-hidden />
                    {mark && !onDay && <span className="visually-hidden">, {MARK_WORD[mark]}</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {legend !== 'none' && (
        <p className={styles.key}>
          <span className={`${styles.dot} ${styles.due}`} /> Due
          {legend === 'overdue' && (
            <>
              <span className={`${styles.dot} ${styles.overdue}`} /> Overdue
            </>
          )}
          <span className={`${styles.dot} ${styles.paid}`} /> Paid
        </p>
      )}
    </div>
  );
}

