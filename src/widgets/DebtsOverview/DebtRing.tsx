'use client';

import { motion } from 'motion/react';
import type { DebtSide } from '@/src/entities/Money';
import { spring } from '@/src/shared/motion/tokens';
import styles from './DebtsOverview.module.css';

/** How much is paid back, as a ring: pink for what you owe, grey for what you are owed. */
export function DebtRing({ percent, side, said = 'paid back' }: { percent: number; side: DebtSide; said?: string }) {
  return (
    <span className={styles.ring} role="img" aria-label={`${percent}% ${said}`}>
      <svg viewBox="0 0 48 48" aria-hidden>
        <circle cx="24" cy="24" r="21" className={styles.ringTrack} />
        {percent > 0 && <motion.circle cx="24" cy="24" r="21" className={side === 'owe' ? styles.ringOwe : styles.ringOwed} initial={{ pathLength: 0 }} animate={{ pathLength: percent / 100 }} transition={spring} />}
      </svg>
      <span className={styles.ringText} aria-hidden>
        {percent}%
      </span>
    </span>
  );
}
