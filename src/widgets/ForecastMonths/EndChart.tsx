'use client';

import { motion } from 'motion/react';
import { amount, axisTicks, marked, useHiddenAmounts, Words, type ForecastEnd, type ForecastMonthView, unit } from '@/src/entities/Money';
import { useIsPhone } from '@/src/shared/lib/useIsPhone';
import { spring } from '@/src/shared/motion/tokens';
import styles from './ForecastMonths.module.css';

const TOP = 20;
const FLOOR = 216;
const HEIGHT = 248;

/** "Money left at the end of each month", against the cushion; `tried` adds a second bar for each month. */
export function EndChart({ months, cushion, tried }: { months: ForecastMonthView[]; cushion: number; tried: ForecastEnd[] | null }) {
  const [hidden] = useHiddenAmounts();
  const phone = useIsPhone();
  const values = [...months.map((m) => m.left), ...(tried ?? []).map((t) => t.left)];
  const up = axisTicks(Math.max(cushion, ...values, 1));
  const step = up[1] ?? 1;
  const low = Math.min(0, ...values);
  const down: number[] = [];
  while (low < 0 && (down[0] ?? 0) > low) down.unshift((down[0] ?? 0) - step / 2);
  const ticks = [...down, ...up];
  const [min, max] = [ticks[0], ticks[ticks.length - 1]];
  const y = (v: number) => FLOOR - ((v - min) / (max - min)) * (FLOOR - TOP);
  const slot = 100 / months.length;

  const bar = (key: string, value: number, x: number, width: number, look: string, label: boolean) => (
    <g key={key}>
      <motion.rect x={`${x}%`} width={`${width}%`} rx="4" className={look} initial={false} animate={{ y: Math.min(y(value), y(0)), height: Math.max(1, Math.abs(y(value) - y(0))) }} transition={spring} />
      {label && !hidden && (
        <text x={`${x + width / 2}%`} y={value < 0 ? y(value) + 12 : y(value) - 6} textAnchor="middle" className={styles.value}>
          {amount(value)}
        </text>
      )}
    </g>
  );

  return (
    <section className={styles.section} aria-labelledby="month-ends">
      <div className={styles.between}>
        <h2 id="month-ends" className={styles.h2}>
          Money left at the end of each month
        </h2>
        {cushion > 0 && (
          <p className={styles.cushionKey}>
            <span className={styles.dash} aria-hidden />
            <span>
              Your cushion, <Words text={marked(cushion)} />
            </span>
          </p>
        )}
      </div>
      <div className={styles.chart} aria-hidden>
        {!hidden && (
          <svg className={styles.axis}>
            {ticks.map((t) => (
              <text key={t} x="0" y={y(t) + 4} className={styles.value}>
                {amount(t)}
              </text>
            ))}
          </svg>
        )}
        <svg className={styles.plot} height={HEIGHT}>
          {ticks.map((t) => (
            <line key={t} x1="0" x2="100%" y1={y(t)} y2={y(t)} className={t === 0 ? styles.floor : styles.grid} />
          ))}
          {cushion > 0 && <line x1="0" x2="100%" y1={y(cushion)} y2={y(cushion)} className={styles.cushion} />}
          {months.map((m, i) => {
            const other = tried?.[i];
            // This month is the same either way.
            const pair = other && !m.current;
            const x = slot * i;
            return (
              <g key={m.month}>
                {bar('now', m.left, x + slot * (pair ? 0.14 : 0.3), slot * (pair ? 0.34 : 0.4), m.left < -0.5 ? styles.red : m.below ? styles.pink : styles.grey, !pair || !phone)}
                {pair && bar('tried', other.left, x + slot * 0.52, slot * 0.34, other.left < -0.5 ? styles.red : styles.dark, true)}
                <text x={`${x + slot / 2}%`} y={HEIGHT - 8} textAnchor="middle" className={m.current ? styles.monthNow : styles.month}>
                  {m.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {tried && (
        <ul className={styles.legend}>
          <li>
            <span className={`${styles.key} ${styles.greyKey}`} /> As planned
          </li>
          <li>
            <span className={`${styles.key} ${styles.darkKey}`} /> If things go on like this
          </li>
        </ul>
      )}
      {!hidden && (
        <div className="visually-hidden">
          <table>
            <caption>Money left at the end of each month</caption>
            <tbody>
              {months.map((m, i) => (
                <tr key={m.month}>
                  <th scope="row">{m.title}</th>
                  <td>
                    {amount(m.left)} {unit()}{m.below ? ', below your cushion' : ''}
                  </td>
                  {tried && <td>{amount(tried[i].left)} {unit()} if things go on like this</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
