'use client';

import { motion } from 'motion/react';
import { amount, shortAmount, type incomeBars } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import styles from './IncomeOverview.module.css';

/** Month by month: what came in, with what is still expected drawn as an outline on the month shown. */
export function IncomeBars({ bars }: { bars: ReturnType<typeof incomeBars> }) {
  const most = Math.max(1, ...bars.map((b) => Math.max(b.value, b.expected ?? 0)));
  return (
    <ul className={styles.bars}>
      {bars.map((b) => {
        const waiting = b.expected !== null && b.expected > b.value + 0.5;
        const top = waiting ? b.expected! : b.value;
        return (
          <li key={b.month} aria-label={`${b.label}: ${amount(b.value)} in${waiting ? `, ${amount(b.expected!)} expected` : ''}`}>
            <span className={styles.barSpace} aria-hidden>
              <motion.span className={`${styles.barStack} ${waiting ? styles.barExpected : ''}`} initial={{ height: 0 }} animate={{ height: `${(top / most) * 100}%` }} transition={spring}>
                <span className={styles.barTop}>{waiting ? `${shortAmount(top)} expected` : shortAmount(b.value)}</span>
                {b.value > 0.5 && (
                  <motion.span className={`${styles.bar} ${b.current ? styles.barNow : ''}`} initial={{ height: 0 }} animate={{ height: `${(b.value / top) * 100}%` }} transition={spring}>
                    {waiting && b.value / most > 0.2 && `${shortAmount(b.value)} in`}
                  </motion.span>
                )}
              </motion.span>
            </span>
            <span className={b.current ? styles.strong : styles.muted} aria-hidden>
              {b.label}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
