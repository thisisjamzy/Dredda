'use client';

// No connection (James, 24 December 2026): shown when a page can't be
// opened because the phone or computer is offline. It must work with
// nothing from the network, so the mark is drawn here, not loaded.

import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { Button } from '@/src/shared/ui';
import styles from './Offline.module.css';

export function OfflineScreen() {
  const [trying, setTrying] = useState(false);

  // Opens the page again by itself as soon as the connection is back.
  useEffect(() => {
    const back = () => window.location.reload();
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, []);

  const retry = () => {
    setTrying(true);
    if (navigator.onLine) window.location.reload();
    else setTimeout(() => setTrying(false), 900);
  };

  return (
    <main className={styles.page}>
      <svg className={styles.mark} viewBox="0 0 57.6 64" aria-label="Dredda" role="img">
        <path d="M26.667 10.667C11.939 10.667 0 22.606 0 37.334C0 52.061 11.939 64 26.667 64L26.667 10.667Z" fill="currentColor" />
        <path d="M30.933 0C45.661 0 57.6 11.939 57.6 26.667C57.6 41.394 45.661 53.333 30.933 53.333L30.933 0Z" className={styles.red} />
      </svg>
      <div className={styles.body}>
        <span className={styles.icon} aria-hidden>
          <WifiOff size={28} />
        </span>
        <h1 className={styles.title}>You are offline</h1>
        <p className={styles.lead}>This page needs the internet to open. Check your mobile data or Wi-Fi, then try again.</p>
        <p className={styles.note}>Dredda opens the page again by itself once you are back online.</p>
      </div>
      <div className={styles.actions}>
        <Button onClick={retry} loading={trying}>
          Try again
        </Button>
        <Button variant="secondary" onClick={() => window.history.back()}>
          Go back
        </Button>
      </div>
    </main>
  );
}
