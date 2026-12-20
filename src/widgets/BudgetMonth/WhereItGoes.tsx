'use client';

import { motion } from 'motion/react';
import { amount, type BudgetChart, type ChartTone } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import styles from './BudgetMonth.module.css';

const TONE: Record<ChartTone, string> = { paid: styles.barPaid, saved: styles.barSaved, togo: styles.barToGo, open: styles.barOpen, over: styles.barOver };
const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.0', '')}m` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
const pc = (n: number) => `${n.toFixed(3)}%`;

/** "Where your 400 000 goes": expenses, savings and what is not planned
 *  stand on each other, then the whole month in one bar. The SVG is drawn in
 *  percentages, so it fits any width without stretching its text. */
export function WhereItGoes({ chart }: { chart: BudgetChart }) {
  const slot = 100 / chart.bars.length;
  const y = (v: number) => 100 - (v / chart.top) * 100;
  return (
    <section className={styles.chartBox} aria-labelledby="where-it-goes">
      <h2 id="where-it-goes" className={styles.h2}>
        {chart.title}
      </h2>
      <ul className={styles.legend} aria-hidden>
        <li>
          <span className={`${styles.dot} ${styles.barPaid}`} />
          Paid
        </li>
        <li>
          <span className={`${styles.dot} ${styles.barSaved}`} />
          Saved
        </li>
        {chart.toGo && (
          <li>
            <span className={`${styles.dot} ${styles.barToGo}`} />
            Still to go
          </li>
        )}
      </ul>
      <div className={styles.plot}>
        <ol className={styles.axis} aria-hidden>
          {[...chart.ticks].reverse().map((t) => (
            <li key={t}>{k(t)}</li>
          ))}
        </ol>
        <div className={styles.plotMain}>
          <svg className={styles.svg} role="img" aria-label={chart.bars.map((b) => `${b.label}: ${amount(b.total)}`).join('. ')}>
            {chart.ticks.map((t) => (
              <line key={t} x1="0" x2="100%" y1={pc(y(t))} y2={pc(y(t))} className={t === 0 ? styles.baseline : styles.grid} />
            ))}
            {chart.bars.map((b, n) => {
              let at = b.base;
              const x = n * slot + slot * 0.14;
              const w = slot * 0.72;
              return (
                <g key={b.key}>
                  {b.parts.map((p, i) => {
                    const from = at;
                    at += p.value;
                    if (p.value <= 0.5) return null;
                    return (
                      <motion.rect
                        key={i}
                        className={`${styles.bar} ${TONE[p.tone]}`}
                        x={pc(x)}
                        width={pc(w)}
                        y={pc(y(from + p.value))}
                        height={pc((p.value / chart.top) * 100)}
                        rx="6"
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={spring}
                      />
                    );
                  })}
                  {b.total > 0.5 && (
                    <text x={pc(n * slot + slot / 2)} y={pc(y(b.base + b.total))} dy="-8" textAnchor="middle" className={styles.barValue}>
                      {amount(b.total)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          <ol className={styles.barLabels} aria-hidden>
            {chart.bars.map((b) => (
              <li key={b.key} className={b.strong ? styles.strong : undefined}>
                {b.label}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
