'use client';

import { motion } from 'motion/react';
import { spring } from '@/src/shared/motion/tokens';
import styles from './SplitBar.module.css';

/** A thin bar in two reds: the solid part from the left (0 to 1), the rest pale. */
export function SplitBar({ share, className }: { share: number; className?: string }) {
  return (
    <span className={`${styles.bar} ${className ?? ''}`} aria-hidden>
      <motion.span className={styles.part} initial={false} animate={{ scaleX: Math.max(0, Math.min(1, share)) }} transition={spring} />
    </span>
  );
}
