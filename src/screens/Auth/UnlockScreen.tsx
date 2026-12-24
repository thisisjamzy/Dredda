'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { greetingFor } from '@/src/core/viewmodels/home';
import { firstName, lockMinutes, lockWords, PIN_LENGTH, signOut } from '@/src/entities/Session';
import { useUnlock } from '@/src/features/UnlockWithPin';
import { useFlowUser } from '@/src/entities/Session';
import { PinDots, PinPad } from '@/src/shared/ui';
import { AuthLink, AuthNotice, AuthQuestion, AuthShell } from '@/src/widgets/AuthShell';
import styles from './Auth.module.css';

export function UnlockScreen() {
  const router = useRouter();
  const { user, ready, preview } = useFlowUser();
  const f = useUnlock(user?.uid ?? null);
  const name = firstName(user?.displayName) || (preview ? 'Ama' : '');
  // Sent here after time away (Locked after time away): say why.
  const [away, setAway] = useState<string | null>(null);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('away') !== '1') return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only readable after mount
    setAway(lockWords(user ? lockMinutes(user.uid) : 5));
  }, [user]);

  async function switchAccount() {
    await signOut();
    router.replace('/sign-in');
  }

  return (
    <AuthShell
      photo="return"
      mobileTop="red"
      centred
      title={away ? (name ? `Welcome back, ${name}` : 'Welcome back') : ready ? greetingFor(new Date(), name) : 'Welcome back'}
      lead={away ? `Locked after ${away} away.` : 'Enter your PIN to open Dredda.'}
      footer={
        name ? (
          <AuthQuestion question={`Not ${name}?`}>
            <AuthLink onClick={switchAccount}>Switch account</AuthLink>
          </AuthQuestion>
        ) : undefined
      }
    >
      <div className={styles.pin}>
        <div className={styles.pinTop}>
          {f.left !== null && (
            <AuthNotice>
              That PIN is not right. You have {f.left} {f.left === 1 ? 'try' : 'tries'} left.
            </AuthNotice>
          )}
          <PinDots length={PIN_LENGTH} filled={f.digits.length} shakeKey={f.shakeKey} label="PIN" />
          <AuthLink href="/forgot-pin">Forgot your PIN?</AuthLink>
        </div>
        <PinPad onDigit={f.onDigit} onBack={f.onBack} disabled={f.checking || !ready} round={f.shakeKey} />
      </div>
    </AuthShell>
  );
}
