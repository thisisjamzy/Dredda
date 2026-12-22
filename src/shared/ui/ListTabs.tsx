'use client';

import { useId } from 'react';
import { motion } from 'motion/react';
import { snap } from '@/src/shared/motion/tokens';
import { Select } from './Select';
import styles from './ListTabs.module.css';

type Props<V extends string> = {
  label: string;
  value: V;
  options: { value: V; label: string }[];
  onChange: (value: V) => void;
};

/** Which part of a list to show: small tabs at the end of the row its name is
 *  on, and one drop-down there on a phone. Never the width of the page. */
export function ListTabs<V extends string>({ label, value, options, onChange }: Props<V>) {
  const id = useId();
  return (
    <>
      <div role="radiogroup" aria-label={label} className={styles.tabs}>
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={o.value === value} className={`${styles.tab} ${o.value === value ? styles.on : ''}`} onClick={() => onChange(o.value)}>
            {o.value === value && <motion.span layoutId={`${id}-thumb`} transition={snap} className={styles.thumb} aria-hidden />}
            <span className={styles.text}>{o.label}</span>
          </button>
        ))}
      </div>
      <Select size="sm" label={label} value={value} options={options} onChange={onChange} className={styles.drop} />
    </>
  );
}
