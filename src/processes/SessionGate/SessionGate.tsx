'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { clearSignedIn } from '@/src/entities/Session';
import { usePreview } from '@/src/shared/lib/usePreview';
import { useSessionFacts } from './useSessionFacts';
import { useLockAfterAway } from './useLockAfterAway';
import styles from './SessionGate.module.css';

/** Wraps the app. Shows nothing but the logo until the visitor is signed
 *  in, confirmed and unlocked; otherwise sends them to the step they are on. */
export function SessionGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const gate = useSessionFacts();
  const preview = usePreview();
  const step = gate.status === 'ready' && preview === false ? gate.step : undefined;
  const open = gate.status === 'ready' && gate.step === null && preview === false;
  useLockAfterAway(open && gate.status === 'ready' ? (gate.user?.uid ?? null) : null);

  useEffect(() => {
    if (!step) return;
    // The session has ended but the browser still holds its signed-in cookie.
    // Left there, proxy.ts would send Welcome straight back here, for ever.
    if (step === '/welcome') clearSignedIn();
    router.replace(step);
  }, [step, router]);

  if (preview) return <>{children}</>;

  if (gate.status === 'ready' && gate.step === null) return <>{children}</>;
  return <GateHold />;
}

/** The brand mark while the session is read. */
export function GateHold() {
  return (
    <div className={styles.hold} role="status" aria-label="Opening Dredda">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/dredda-mark-colour.svg" alt="" className={styles.mark} />
    </div>
  );
}
