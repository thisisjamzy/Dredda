'use client';

import type { MouseEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check } from 'lucide-react';
import { exit, spring } from '@/src/shared/motion/tokens';
import styles from './Controls.module.css';

type Props = {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  /** Hide the label (the row around it already says what it is). */
  hideLabel?: boolean;
  className?: string;
};

/** A square check box; the tick springs in (docs/MOTION.md). */
export function Checkbox({ checked, onChange, label, hideLabel = true, className }: Props) {
  return (
    <label className={`${styles.checkRow} ${className ?? ''}`} onClick={(e: MouseEvent) => e.stopPropagation()}>
      <input type="checkbox" className={styles.nativeInput} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className={`${styles.box} ${checked ? styles.boxOn : ''}`} aria-hidden>
        <AnimatePresence initial={false}>
          {checked && (
            <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0, transition: exit }} transition={spring} className={styles.tick}>
              <Check size={14} strokeWidth={3} />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <span className={hideLabel ? 'visually-hidden' : styles.checkLabel}>{label}</span>
    </label>
  );
}
