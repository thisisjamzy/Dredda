'use client';

import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { spring } from '@/src/shared/motion/tokens';
import styles from './Settings.module.css';

/** The steps along the top of a flow: done ones ticked, the open one named. */
export function StepBar<S extends string>({ steps, step }: { steps: { id: S; label: string }[]; step: S }) {
  const at = steps.findIndex((s) => s.id === step);
  return (
    <ol className={`${styles.steps} ${steps.length === 4 ? styles.steps4 : ''}`} aria-label="Steps">
      {steps.map((s, i) => (
        <li key={s.id} className={i <= at ? styles.stepOn : undefined} aria-current={i === at ? 'step' : undefined}>
          <span className={styles.stepDot}>{i < at ? <Check size={14} aria-label="Done" /> : i + 1}</span>
          {i === at && <span>{s.label}</span>}
          <motion.span className={styles.stepBar} initial={false} animate={{ scaleX: i <= at ? 1 : 0 }} transition={spring} aria-hidden />
        </li>
      ))}
    </ol>
  );
}
