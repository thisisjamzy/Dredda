'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { addPinTry, checkPin, markUnlocked, MAX_PIN_TRIES, PIN_LENGTH, pinTries, takeReturn, triesLeft } from '@/src/entities/Session';

/** The returning user's PIN. Each wrong PIN counts; after five the PIN is
 *  paused and the password is needed (handover section 7). */
export function useUnlock(uid: string | null) {
  const router = useRouter();
  const [digits, setDigits] = useState('');
  const [left, setLeft] = useState<number | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [checking, setChecking] = useState(false);

  const check = useCallback(
    async (pin: string) => {
      if (!uid) return;
      setChecking(true);
      const ok = await checkPin(uid, pin).catch(() => false);
      if (ok) {
        markUnlocked(uid);
        router.replace(takeReturn() ?? '/home');
        return;
      }
      const tries = addPinTry(uid);
      setChecking(false);
      setDigits('');
      setShakeKey((k) => k + 1);
      if (tries >= MAX_PIN_TRIES) router.replace('/locked');
      else setLeft(triesLeft(tries));
    },
    [uid, router],
  );

  const onDigit = useCallback(
    (d: string) => {
      if (checking) return;
      setDigits((cur) => {
        if (cur.length >= PIN_LENGTH) return cur;
        const next = cur + d;
        if (next.length === PIN_LENGTH) window.setTimeout(() => check(next), 120);
        return next;
      });
    },
    [check, checking],
  );

  const onBack = useCallback(() => setDigits((cur) => cur.slice(0, -1)), []);

  return { digits, left, shakeKey, checking, onDigit, onBack, alreadyLocked: uid ? pinTries(uid) >= MAX_PIN_TRIES : false };
}
