'use client';

import { useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { Amount, type ForecastView, type OneOff } from '@/src/entities/Money';
import { Movable } from './Movable';
import styles from './ForecastMonths.module.css';

type Props = {
  view: ForecastView;
  walletName: (id: string | null) => string;
  onOpen: (payment: OneOff, el: HTMLElement) => void;
  onDrop: (payment: OneOff, place: string) => void;
};

/** One column for each month: money in, what goes out, and the one-off payments that can move. */
export function MonthBoard({ view, walletName, onOpen, onDrop }: Props) {
  const [over, setOver] = useState<string | null>(null);
  const later = 'later';
  const card = (o: OneOff) => {
    const inside = (
      <>
        <span className={styles.cardTop}>
          <span>{o.name}</span>
          {o.canMove && <ArrowRightLeft size={16} aria-hidden className={styles.icon} />}
        </span>
        <Amount value={o.amount} className={styles.cardFigure} />
        <span className={styles.due}>{o.due}</span>
        <span className={styles.small}>{o.basket}</span>
        {o.walletId && <span className={styles.small}>From {walletName(o.walletId)}</span>}
      </>
    );
    return (
      <li key={o.key}>
        {o.canMove ? (
          <Movable label={`Move ${o.name}. ${o.due}`} className={styles.card} onOpen={(el) => onOpen(o, el)} onOver={setOver} onDrop={(place) => onDrop(o, place)}>
            {inside}
          </Movable>
        ) : (
          <div className={styles.card}>{inside}</div>
        )}
      </li>
    );
  };
  return (
    <div className={styles.scroller} role="group" aria-label="Payments by month" tabIndex={0}>
      <ol className={styles.board}>
        {view.months.slice(1).map((m) => (
          <li key={m.month} data-place={m.month} className={`${styles.column} ${over?.startsWith(m.month) ? styles.over : ''}`}>
            <h3 className={styles.columnTitle}>{m.title}</h3>
            <p className={m.below ? styles.lowLine : styles.small}>
              Left at the end: <Amount value={m.left} />
            </p>
            <ul className={styles.cards}>
              {(
                [
                  ['Money in', m.income, m.incomeFrom, '+'],
                  ['Every month', m.monthly, m.monthlyFrom, ''],
                  ['Savings', m.savings, m.savingsFor, ''],
                  ['Unplanned', m.unplanned, 'Your usual pace', ''],
                ] as const
              ).map(([label, value, note, sign]) => (
                <li key={label} className={styles.lane}>
                  <span className={styles.small}>{label}</span>
                  <span className={styles.laneFigure}>
                    {value > 0.5 ? sign : ''}
                    <Amount value={value} />
                  </span>
                  <span className={styles.note}>{note}</span>
                </li>
              ))}
              {m.oneOffs.map(card)}
            </ul>
          </li>
        ))}
        <li data-place={later} className={`${styles.column} ${over === later ? styles.over : ''}`}>
          <h3 className={styles.columnTitle}>Later</h3>
          <p className={styles.small}>{view.later.label}</p>
          <ul className={styles.cards}>{view.later.oneOffs.map(card)}</ul>
        </li>
      </ol>
    </div>
  );
}
