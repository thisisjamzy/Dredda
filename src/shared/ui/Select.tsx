'use client';

import { useId, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { AnchoredMenu } from './AnchoredMenu';
import { PressButton } from './PressButton';
import styles from './Select.module.css';

export interface SelectOption<V extends string> {
  value: V;
  label: string;
}

type Props<V extends string> = {
  value: V;
  options: SelectOption<V>[];
  onChange: (value: V) => void;
  /** Shown above the box; also its accessible name. */
  label: string;
  showLabel?: boolean;
  /** What the box says, when it differs from the chosen option's label. */
  display?: string;
  size?: 'sm' | 'md';
  /** The edge its menu lines up with: 'end' for one at the right of a row. */
  align?: 'start' | 'end';
  className?: string;
};

/** A box that opens its choices in a menu anchored under it. */
export function Select<V extends string>({ value, options, onChange, label, showLabel = false, display, size = 'md', align = 'start', className }: Props<V>) {
  const [open, setOpen] = useState(false);
  const labelId = useId();
  const chosen = options.find((o) => o.value === value);
  return (
    <div data-field className={`${styles.field} ${className ?? ''}`}>
      {showLabel && (
        <span id={labelId} className={styles.label}>
          {label}
        </span>
      )}
      <div className={styles.anchor}>
        <PressButton
          className={`${styles.box} ${size === 'sm' ? styles.sm : ''}`}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={showLabel ? undefined : label}
          aria-labelledby={showLabel ? labelId : undefined}
          onClick={() => setOpen((o) => !o)}
        >
          <span className={styles.value}>{display ?? chosen?.label ?? ''}</span>
          <ChevronDown size={18} aria-hidden />
        </PressButton>
        <AnchoredMenu open={open} onClose={() => setOpen(false)} label={label} align={align}>
          <ul className={styles.list}>
            {options.map((o) => (
              <li key={o.value}>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={o.value === value}
                  className={`${styles.option} ${o.value === value ? styles.chosen : ''}`}
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                >
                  {o.label}
                  {o.value === value && <Check size={18} aria-hidden className={styles.check} />}
                </button>
              </li>
            ))}
          </ul>
        </AnchoredMenu>
      </div>
    </div>
  );
}
