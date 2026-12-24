'use client';

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Delete } from 'lucide-react';
import { shake, shakeTransition, snap } from '@/src/shared/motion/tokens';
import { PressButton } from './PressButton';
import { PIN_KEYS, shuffledKeys, type PinKey as Key } from '@/src/shared/lib/pinKeys';
import styles from './PinPad.module.css';

const KEYS = PIN_KEYS;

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
  /** Shuffle the digits again when this changes, such as after a wrong PIN. */
  round?: number;
};

/** The number pad. Also listens to the keyboard: digits and Backspace. */
export function PinPad({ onDigit, onBack, disabled = false, round = 0 }: PadProps) {
  // Shuffled in the browser only: the server's page and the first paint must
  // match, so the keys stay hidden for that moment.
  const [keys, setKeys] = useState<Key[] | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new order each time the pad is shown
    setKeys(shuffledKeys());
  }, [round]);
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
    <div className={`${styles.pad} ${keys ? '' : styles.hidden}`}>
      {(keys ?? KEYS).map((k) =>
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
