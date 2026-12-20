'use client';

import { useId } from 'react';
import type React from 'react';
import type { LucideIcon } from 'lucide-react';
import { PressButton } from './PressButton';
import styles from './RadioCards.module.css';

export interface RadioCard<V extends string> {
  value: V;
  title: string;
  note: string;
  icon?: LucideIcon;
}

type Props<V extends string> = {
  /** Its heading; it can hold a line under the name. */
  label: React.ReactNode;
  value: V;
  options: RadioCard<V>[];
  onChange: (value: V) => void;
};

/** One choice from a few, each a card with a title and a line about it. */
export function RadioCards<V extends string>({ label, value, options, onChange }: Props<V>) {
  const id = useId();
  return (
    <div className={styles.field}>
      <span id={id} className={styles.label}>
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={id} className={styles.cards}>
        {options.map(({ value: v, title, note, icon: Icon }) => {
          const on = v === value;
          return (
            <PressButton key={v} role="radio" aria-checked={on} className={`${styles.card} ${on ? styles.on : ''}`} onClick={() => onChange(v)}>
              {Icon && (
                <span className={styles.icon} aria-hidden>
                  <Icon size={20} />
                </span>
              )}
              <span className={styles.text}>
                <span className={styles.title}>{title}</span>
                <span className={styles.note}>{note}</span>
              </span>
              <span className={styles.ring} aria-hidden>
                {on && <span className={styles.dot} />}
              </span>
            </PressButton>
          );
        })}
      </div>
    </div>
  );
}
