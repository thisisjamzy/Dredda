'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useSessionFacts } from './useSessionFacts';
import styles from './SessionGate.module.css';

/** Wraps the app. Shows nothing but the logo until the visitor is signed
 *  in, confirmed and unlocked; otherwise sends them to the step they are on. */
export function SessionGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const gate = useSessionFacts();
  const step = gate.status === 'ready' ? gate.step : undefined;

  useEffect(() => {
    if (step) router.replace(step);
  }, [step, router]);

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
