'use client';

import { motion } from 'motion/react';
import { useLinkStatus } from 'next/link';
import { spin, spinTransition } from '@/src/shared/motion/tokens';
import styles from './Spinner.module.css';

/** The circle a button shows while what it started is still going. It sits
 *  over the button's own content, which keeps its place but is hidden. */
export function Spinner() {
  return (
    <motion.svg className={styles.spinner} viewBox="0 0 24 24" fill="none" animate={spin} transition={spinTransition} role="status" aria-label="Loading">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </motion.svg>
  );
}

/** Inside a button link: the circle while its page is on the way. */
export function LinkSpinner() {
  const { pending } = useLinkStatus();
  return pending ? <Spinner /> : null;
}
