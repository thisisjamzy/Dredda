'use client';

import { forwardRef, useId, useState, type ComponentPropsWithoutRef } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import styles from './TextField.module.css';

type Props = ComponentPropsWithoutRef<'input'> & {
  label: string;
  hint?: string;
  /** Shown under the field in black. Red never means an error in Dredda. */
  error?: string | null;
  /** A unit after the value, such as FCFA. */
  suffix?: string;
};

export const TextField = forwardRef<HTMLInputElement, Props>(function TextField({ label, hint, error, suffix, className, type = 'text', ...props }, ref) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const isPassword = type === 'password';
  const note = error ?? hint;
  return (
    <div data-field className={`${styles.field} ${className ?? ''}`}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div className={`${styles.control} ${error ? styles.invalid : ''}`}>
        <input
          ref={ref}
          id={id}
          type={isPassword && shown ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          className={styles.input}
          {...props}
        />
        {suffix && (
          <span className={styles.suffix} aria-hidden>
            {suffix}
          </span>
        )}
        {isPassword && (
          <button type="button" className={styles.reveal} onClick={() => setShown(!shown)} aria-label={shown ? 'Hide password' : 'Show password'}>
            {shown ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
          </button>
        )}
      </div>
      {note && (
        <p id={`${id}-note`} className={error ? styles.error : styles.hint} role={error ? 'alert' : undefined}>
          {note}
        </p>
      )}
    </div>
  );
});
