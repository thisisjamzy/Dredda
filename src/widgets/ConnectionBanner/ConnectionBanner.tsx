'use client';

// While the phone or computer has no internet, a small bar says so at the
// top of every page; when the connection comes back it says so for a few
// seconds, then goes (James, 24 December 2026). Pages that cannot open at
// all show the No connection screen instead (app/~offline).

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Wifi, WifiOff } from 'lucide-react';
import { exit, snap } from '@/src/shared/motion/tokens';
import styles from './ConnectionBanner.module.css';

type State = 'online' | 'offline' | 'back';

export function ConnectionBanner() {
  const [state, setState] = useState<State>('online');

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = () => {
      clearTimeout(timer);
      setState('offline');
    };
    const on = () => {
      setState((s) => (s === 'offline' ? 'back' : 'online'));
      timer = setTimeout(() => setState('online'), 3000);
    };
    if (!navigator.onLine) off();
    window.addEventListener('offline', off);
    window.addEventListener('online', on);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('offline', off);
      window.removeEventListener('online', on);
    };
  }, []);

  return (
    <div className={styles.layer} aria-live="polite">
      <AnimatePresence>
        {state !== 'online' && (
          <motion.p
            key={state}
            className={`${styles.bar} ${state === 'back' ? styles.back : ''}`}
            role="status"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12, transition: exit }}
            transition={snap}
          >
            {state === 'offline' ? <WifiOff size={18} aria-hidden /> : <Wifi size={18} aria-hidden />}
            {state === 'offline' ? 'You are offline. Changes may not save until you are back.' : 'Back online'}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
