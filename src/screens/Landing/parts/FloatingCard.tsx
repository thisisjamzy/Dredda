'use client';

import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { bob, bobTransition, driftFrom, reveal } from '@/src/shared/motion/tokens';
import styles from './parts.module.css';

type Props = {
  className?: string;
  /** The round icon; leave out for a card with its own contents. */
  icon?: ReactNode;
  tone?: 'pink' | 'red' | 'black' | 'ivory';
  label?: string;
  value?: string;
  note?: string;
  /** Leaves the note out on phones, where the card covers a small screen. */
  shortOnPhone?: boolean;
  /** Which side it drifts in from. */
  from?: 'left' | 'right';
  /** Seconds into its bobbing, so two cards are never in step. */
  offset?: number;
  children?: ReactNode;
};

/** A small white card that floats over a screen: it drifts in from its side,
 *  then bobs. It repeats what the page says, so screen readers skip it. */
export function FloatingCard({ className, icon, tone = 'pink', label, value, note, shortOnPhone = false, from = 'left', offset = 0, children }: Props) {
  return (
    <motion.div
      aria-hidden
      className={`${styles.float} ${className ?? ''}`}
      initial={{ opacity: 0, x: from === 'left' ? -driftFrom : driftFrom }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true }}
      transition={{ ...reveal, delay: 0.3 }}
    >
      <motion.div className={children ? styles.floatBox : styles.floatCard} animate={bob} transition={{ ...bobTransition, delay: 0.8 + offset }}>
        {children ?? (
          <>
            <span className={`${styles.floatIcon} ${styles[tone]}`}>{icon}</span>
            <span className={styles.floatWords}>
              <span className="text-caption text-muted">{label}</span>
              <span className={styles.floatValue}>{value}</span>
              {note && <span className={`text-caption text-muted ${shortOnPhone ? styles.notOnPhone : ''}`}>{note}</span>}
            </span>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
