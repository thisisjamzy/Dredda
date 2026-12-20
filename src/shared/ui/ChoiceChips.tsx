'use client';

import { useId } from 'react';
import { PressButton } from './PressButton';
import styles from './ChoiceChips.module.css';

type Props<V extends string> = {
  label: string;
  value: V;
  options: { value: V; label: string }[];
  onChange: (value: V) => void;
};

/** One choice from a few, as a row of pills ("One time", "Every week"...). */
export function ChoiceChips<V extends string>({ label, value, options, onChange }: Props<V>) {
  const id = useId();
  return (
    <div className={styles.field}>
      <span id={id} className={styles.label}>
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={id} className={styles.chips}>
        {options.map((o) => (
          <PressButton key={o.value} role="radio" aria-checked={o.value === value} className={`${styles.chip} ${o.value === value ? styles.on : ''}`} onClick={() => onChange(o.value)}>
            {o.label}
          </PressButton>
        ))}
      </div>
    </div>
  );
}
