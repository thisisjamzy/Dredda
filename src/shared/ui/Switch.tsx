'use client';

import type React from 'react';
import { motion } from 'motion/react';
import { spring } from '@/src/shared/motion/tokens';
import styles from './Controls.module.css';

/** An on and off switch with its label on the left; the knob springs across. */
export function Switch({ checked, onChange, label, className, disabled = false }: { checked: boolean; onChange: (next: boolean) => void; label: React.ReactNode; className?: string; /** Shown as it is: it cannot be changed. */ disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className={`${styles.switchRow} ${className ?? ''}`} disabled={disabled} onClick={() => onChange(!checked)}>
      <span>{label}</span>
      <span className={`${styles.track} ${checked ? styles.trackOn : ''}`} aria-hidden>
        <motion.span layout transition={spring} className={styles.knob} />
      </span>
    </button>
  );
}
