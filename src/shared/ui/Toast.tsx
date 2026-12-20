'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { CircleCheck } from 'lucide-react';
import { exit, spring } from '@/src/shared/motion/tokens';
import { PressButton } from './PressButton';
import styles from './Toast.module.css';

const SHOWN_MS = 8000;

type Props = {
  /** Null hides it. */
  message: string | null;
  onClose: () => void;
  /** One action, such as Undo. */
  action?: { label: string; run: () => void };
};

/** A short message at the bottom of the screen that goes by itself. */
export function Toast({ message, onClose, action }: Props) {
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onClose, SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [message, onClose]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className={styles.region} role="status" aria-live="polite">
      <AnimatePresence>
        {message && (
          <motion.div key={message} className={styles.toast} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0, transition: spring }} exit={{ opacity: 0, y: 8, transition: exit }}>
            <CircleCheck size={20} aria-hidden className={styles.icon} />
            <span className={styles.text}>{message}</span>
            {action && (
              <PressButton
                className={styles.action}
                onClick={() => {
                  action.run();
                  onClose();
                }}
              >
                {action.label}
              </PressButton>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
