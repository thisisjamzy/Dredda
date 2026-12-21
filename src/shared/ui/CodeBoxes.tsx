'use client';

import { useId, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { caretBlink, caretTransition, shake, shakeTransition } from '@/src/shared/motion/tokens';
import styles from './CodeBoxes.module.css';

type Props = {
  value: string;
  onChange: (digits: string) => void;
  length?: number;
  /** Red outlines: the code was not right. */
  invalid?: boolean;
  disabled?: boolean;
  label: string;
  /** Says what went wrong under the boxes; linked for screen readers. */
  describedBy?: string;
};

/** A one-time code as separate boxes. Underneath it is one input, so
 *  typing, pasting a whole code and the phone's code suggestion all work. */
export function CodeBoxes({ value, onChange, length = 5, invalid = false, disabled = false, label, describedBy }: Props) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const still = useReducedMotion();
  const active = Math.min(value.length, length - 1);
  return (
    <motion.div className={styles.wrap} animate={invalid && !still ? shake : { x: 0 }} transition={shakeTransition} key={invalid ? 'bad' : 'ok'}>
      <label htmlFor={id} className={styles.hidden}>
        {label}
      </label>
      <input
        id={id}
        className={styles.input}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, length))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d*"
        maxLength={length}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        autoFocus
      />
      <div className={styles.boxes} aria-hidden>
        {Array.from({ length }, (_, i) => {
          const here = focused && i === active && value.length < length;
          return (
            <span key={i} className={`${styles.box} ${here ? styles.here : ''} ${invalid ? styles.bad : ''}`}>
              {value[i] ?? ''}
              {here && !value[i] && <motion.span className={styles.caret} animate={still ? undefined : caretBlink} transition={caretTransition} />}
            </span>
          );
        })}
      </div>
    </motion.div>
  );
}
