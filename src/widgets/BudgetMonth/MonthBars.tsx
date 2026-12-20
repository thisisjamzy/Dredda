'use client';

import { motion } from 'motion/react';
import { amount, type UnplannedView } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import styles from './Unplanned.module.css';

/** "Month by month": six months of unplanned spending, the one shown in red. */
export function MonthBars({ bars, trend }: Pick<UnplannedView, 'bars' | 'trend'>) {
  const top = Math.max(1, ...bars.map((b) => b.value));
  return (
    <section className={styles.section} aria-labelledby="month-by-month">
      <h2 id="month-by-month" className={styles.h2}>
        Month by month
      </h2>
      <p className={styles.muted}>{trend}</p>
      <ol className={styles.bars}>
        {bars.map((b) => (
          <li key={b.month} className={`${styles.barColumn} ${b.current ? styles.current : ''}`}>
            <svg className={styles.barPlot} role="img" aria-label={`${amount(b.value)} FCFA`}>
              <motion.rect
                className={styles.bar}
                x="0"
                width="100%"
                y={`${100 - (b.value / top) * 100}%`}
                height={`${(b.value / top) * 100}%`}
                rx="6"
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={spring}
              />
              <text x="50%" y={`${100 - (b.value / top) * 100}%`} dy="-6" textAnchor="middle" className={styles.barValue}>
                {amount(b.value)}
              </text>
            </svg>
            <span className={styles.barLabel}>{b.label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
