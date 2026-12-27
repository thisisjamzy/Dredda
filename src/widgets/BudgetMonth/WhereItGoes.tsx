'use client';

import { motion } from 'motion/react';
import { amount, type BudgetChart, type ChartTone } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import styles from './BudgetMonth.module.css';

const TONE: Record<ChartTone, string> = { paid: styles.segPaid, saved: styles.segSaved, togo: styles.segToGo, open: styles.segOpen, over: styles.segOver };
const pct = (n: number, whole: number) => (whole > 0 ? Math.round((n / whole) * 100) : 0);

/** "Where your 13 979 128 goes" (James, 27 December 2026): the month's money
 *  as one bar, split into what is paid, still to pay, saved, still to save,
 *  kept for later and not planned yet, each with its amount and share. Going
 *  over shows past the end of the bar. */
export function WhereItGoes({ chart }: { chart: BudgetChart }) {
  const over = chart.split.find((x) => x.key === 'over');
  const inBar = chart.split.filter((x) => x.key !== 'over');
  const whole = chart.whole + (over?.value ?? 0);
  return (
    <section className={styles.chartBox} aria-labelledby="where-it-goes">
      <h2 id="where-it-goes" className={styles.h2}>
        {chart.title}
      </h2>
      <div className={styles.splitBar} role="img" aria-label={chart.split.map((x) => `${x.label}: ${amount(x.value)}`).join('. ')}>
        {inBar.map((x) => (
          <motion.span key={x.key} className={`${styles.seg} ${TONE[x.tone]}`} style={{ flexGrow: x.value }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={spring} />
        ))}
        {over && <motion.span className={`${styles.seg} ${styles.segOver}`} style={{ flexGrow: over.value }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={spring} />}
      </div>
      <ul className={styles.splitList}>
        {chart.split.map((x) => (
          <li key={x.key} className={styles.splitRow}>
            <span className={`${styles.splitDot} ${TONE[x.tone]}`} aria-hidden />
            <span className={styles.splitLabel}>{x.label}</span>
            <span className={styles.splitShare}>{pct(x.value, whole)}%</span>
            <span className={styles.splitAmount}>{amount(x.value)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
