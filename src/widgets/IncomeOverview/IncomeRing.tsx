'use client';

import { motion } from 'motion/react';
import { Clock } from 'lucide-react';
import { spring } from '@/src/shared/motion/tokens';
import styles from './IncomeOverview.module.css';

/** How much of an income is in. A forecast has a clock: nothing is in yet. */
export function IncomeRing({ percent, big = false, said = 'in' }: { percent: number | null; big?: boolean; said?: string }) {
  return (
    <span className={`${styles.ring} ${big ? styles.ringBig : ''}`} role="img" aria-label={percent === null ? 'Not here yet' : `${percent}% ${said}`}>
      <svg viewBox="0 0 48 48" aria-hidden>
        <circle cx="24" cy="24" r="21" className={percent === null ? styles.ringWaiting : styles.ringTrack} />
        {percent !== null && percent > 0 && <motion.circle cx="24" cy="24" r="21" className={styles.ringFill} initial={{ pathLength: 0 }} animate={{ pathLength: percent / 100 }} transition={spring} />}
      </svg>
      <span className={styles.ringText} aria-hidden>
        {percent === null ? <Clock size={18} /> : `${percent}%`}
      </span>
    </span>
  );
}
