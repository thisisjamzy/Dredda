'use client';

import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { hasAvatar, hasPin, isUnlocked, nextStep, pinTries, useAuthUser, type Step } from '@/src/entities/Session';

export type Gate = { status: 'loading' } | { status: 'ready'; user: User | null; step: Step };

/** Reads everything nextStep needs: the Firebase user, the confirmed
 *  email, the PIN, this session's unlock and the wrong tries. */
export function useSessionFacts(): Gate {
  const auth = useAuthUser();
  const [gate, setGate] = useState<Gate>({ status: 'loading' });

  useEffect(() => {
    if (auth.status === 'loading') return;
    let live = true;
    (async () => {
      const user = auth.user;
      const confirmed = Boolean(user?.emailVerified);
      // A read that fails counts as chosen, so a bad connection never loops back here.
      const [pin, avatar] = user && confirmed ? await Promise.all([hasPin(user.uid).catch(() => false), hasAvatar(user.uid).catch(() => true)]) : [false, false];
      if (!live) return;
      setGate({
        status: 'ready',
        user,
        step: nextStep({
          signedIn: Boolean(user),
          emailVerified: confirmed,
          hasAvatar: avatar,
          hasPin: pin,
          unlocked: user ? isUnlocked(user.uid) : false,
          pinTries: user ? pinTries(user.uid) : 0,
        }),
      });
    })();
    return () => {
      live = false;
    };
  }, [auth]);

  return gate;
}
