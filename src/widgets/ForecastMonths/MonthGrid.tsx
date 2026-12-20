'use client';

import { useState } from 'react';
import { Amount, onDayOf, onNoDay, type ForecastRow, type ForecastView } from '@/src/entities/Money';
import { monthGrid, WEEKDAY_NAMES } from '@/src/shared/lib/monthGrid';
import { dayKey } from '@/src/shared/lib/dates';
import { PressButton } from '@/src/shared/ui';
import { Movable } from './Movable';
import styles from './ForecastMonths.module.css';

const LOOK: Record<ForecastRow['lane'], string> = { income: styles.chipIn, monthly: styles.chipOut, savings: styles.chipSaved, oneoff: styles.chipOneOff };

type Props = {
  view: ForecastView;
  month: string;
  onMonth: (month: string) => void;
  onOpen: (row: ForecastRow, el: HTMLElement) => void;
  onDrop: (row: ForecastRow, place: string) => void;
};

/** A real month, with every payment on its day. One-off payments drag to another day, or onto a month above. */
export function MonthGrid({ view, month, onMonth, onOpen, onDrop }: Props) {
  const [over, setOver] = useState<string | null>(null);
  const shown = view.months.find((m) => m.month === month) ?? view.months[1];
  const loose = onNoDay(shown);
  const weeks = monthGrid(Number(shown.month.slice(0, 4)), Number(shown.month.slice(5)) - 1);
  const chip = (r: ForecastRow) => {
    const inside = (
      <>
        <span className={styles.chipName}>{r.name}</span>
        <span>
          {r.lane === 'income' ? '+' : ''}
          <Amount value={r.amount} />
        </span>
      </>
    );
    return (
      <li key={r.key}>
        {r.payment ? (
          <Movable label={`Move ${r.name}`} className={`${styles.chip} ${LOOK[r.lane]}`} onOpen={(el) => onOpen(r, el)} onOver={setOver} onDrop={(place) => onDrop(r, place)}>
            {inside}
          </Movable>
        ) : (
          <span className={`${styles.chip} ${LOOK[r.lane]}`}>{inside}</span>
        )}
      </li>
    );
  };
  return (
    <div className={styles.calendar}>
      <div role="radiogroup" aria-label="Month to show" className={styles.tiles}>
        {view.months.slice(1).map((m) => (
          <PressButton key={m.month} role="radio" aria-checked={m.month === shown.month} data-place={m.month} className={`${styles.tile} ${m.month === shown.month ? styles.tileOn : ''} ${over === m.month ? styles.over : ''}`} onClick={() => onMonth(m.month)}>
            <span>{m.title}</span>
            <span className={m.below ? styles.lowLine : styles.small}>
              <Amount value={m.left} /> left
            </span>
          </PressButton>
        ))}
      </div>
      <table className={styles.grid7}>
        <caption className="visually-hidden">{shown.title}</caption>
        <thead>
          <tr>
            {WEEKDAY_NAMES.map((d) => (
              <th key={d} scope="col" abbr={d}>
                {d.slice(0, 3)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={dayKey(week[0].date)}>
              {week.map(({ date, inMonth }) =>
                inMonth ? (
                  <td key={dayKey(date)} data-place={dayKey(date)} className={over === dayKey(date) ? styles.over : undefined}>
                    <span className={styles.dayNumber}>{date.getDate()}</span>
                    <ul className={styles.chips}>{onDayOf(shown, date).map(chip)}</ul>
                  </td>
                ) : (
                  <td key={dayKey(date)} />
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {loose.length > 0 && (
        <div className={styles.loose}>
          <h3 className={styles.small}>On no set day in {shown.word}</h3>
          <ul className={styles.looseList}>{loose.map(chip)}</ul>
        </div>
      )}
      <div>
        <p className={styles.strong}>
          Left at the end of {shown.word}: <Amount value={shown.left} />
        </p>
        <p className={styles.small}>Drag a red payment to another day, or onto another month above. You can also press it to choose.</p>
      </div>
    </div>
  );
}
