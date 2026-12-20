'use client';

import { useId } from 'react';
import { motion } from 'motion/react';
import { snap } from '@/src/shared/motion/tokens';
import styles from './Segmented.module.css';

type Props<V extends string> = {
  label: string;
  value: V;
  options: { value: V; label: string }[];
  onChange: (value: V) => void;
  /** Keep the label for screen readers only. */
  quiet?: boolean;
};

/** Two or three choices side by side in one grey pill; the white part slides to the chosen one. */
export function Segmented<V extends string>({ label, value, options, onChange, quiet = false }: Props<V>) {
  const id = useId();
  return (
    <div className={styles.field}>
      <span id={id} className={quiet ? 'visually-hidden' : styles.label}>
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={id} className={styles.bar}>
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={o.value === value} className={`${styles.part} ${o.value === value ? styles.on : ''}`} onClick={() => onChange(o.value)}>
            {o.value === value && <motion.span layoutId={`${id}-thumb`} transition={snap} className={styles.thumb} aria-hidden />}
            <span className={styles.text}>{o.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
