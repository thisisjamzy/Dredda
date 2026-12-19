'use client';

import { useEffect } from 'react';
import { motion } from 'motion/react';
import { Delete } from 'lucide-react';
import { shake, shakeTransition, snap } from '@/src/shared/motion/tokens';
import { PressButton } from './PressButton';
import styles from './PinPad.module.css';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'] as const;

type DotsProps = {
  length: number;
  filled: number;
  /** Changes to shake the dots once, after a wrong or mismatched PIN. */
  shakeKey?: number;
  label: string;
};

/** Five dots: entered digits in red, the next one outlined, the rest grey. */
export function PinDots({ length, filled, shakeKey = 0, label }: DotsProps) {
  return (
    <motion.div
      key={shakeKey}
      className={styles.dots}
      role="img"
      aria-label={`${label}: ${filled} of ${length} digits entered`}
      animate={shakeKey ? shake : undefined}
      transition={shakeTransition}
    >
      {Array.from({ length }, (_, i) => (
        <motion.span
          key={i}
          className={`${styles.dot} ${i < filled ? styles.filled : i === filled ? styles.current : ''}`}
          animate={{ scale: i < filled ? [1.25, 1] : 1 }}
          transition={snap}
        />
      ))}
    </motion.div>
  );
}

type PadProps = {
  onDigit: (d: string) => void;
  onBack: () => void;
  disabled?: boolean;
};

/** The number pad. Also listens to the keyboard: digits and Backspace. */
export function PinPad({ onDigit, onBack, disabled = false }: PadProps) {
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (/^\d$/.test(e.key)) onDigit(e.key);
      else if (e.key === 'Backspace') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [disabled, onDigit, onBack]);

  return (
    <div className={styles.pad}>
      {KEYS.map((k) =>
        k === '' ? (
          <span key="blank" />
        ) : (
          <PressButton
            key={k}
            className={styles.key}
            disabled={disabled}
            aria-label={k === 'back' ? 'Delete the last digit' : k}
            onClick={() => (k === 'back' ? onBack() : onDigit(k))}
          >
            {k === 'back' ? <Delete size={22} aria-hidden /> : k}
          </PressButton>
        ),
      )}
    </div>
  );
}
