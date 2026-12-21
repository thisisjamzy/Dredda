'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authErrorMessage, markUnlocked, PIN_LENGTH, setPin } from '@/src/entities/Session';

type Stage = 'create' | 'confirm' | 'done';

/** Pick 5 digits, enter them again, save. A mismatch shakes the dots and
 *  starts the second entry again. Coming from Sign in on an account with no
 *  PIN, it ends on "Your PIN is set" (build brief A3); else it opens Home. */
export function useCreatePin(uid: string | null, fromSignIn = false) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>('create');
  const [first, setFirst] = useState('');
  const [digits, setDigits] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const finish = useCallback(
    async (entered: string) => {
      if (stage === 'create') {
        setFirst(entered);
        setDigits('');
        setStage('confirm');
        return;
      }
      if (entered !== first) {
        setMismatch(true);
        setShakeKey((k) => k + 1);
        setDigits('');
        return;
      }
      if (!uid) return;
      setSaving(true);
      try {
        await setPin(uid, entered);
        markUnlocked(uid);
        if (fromSignIn) {
          setStage('done');
          setSaving(false);
        } else router.replace('/home');
      } catch (err) {
        setError(authErrorMessage(err));
        setDigits('');
        setSaving(false);
      }
    },
    [stage, first, uid, router, fromSignIn],
  );

  const onDigit = useCallback(
    (d: string) => {
      if (saving) return;
      setError(null);
      setDigits((cur) => {
        if (cur.length >= PIN_LENGTH) return cur;
        const next = cur + d;
        if (next.length === PIN_LENGTH) window.setTimeout(() => finish(next), 120);
        return next;
      });
    },
    [finish, saving],
  );

  const onBack = useCallback(() => setDigits((cur) => cur.slice(0, -1)), []);

  function startOver() {
    setStage('create');
    setFirst('');
    setDigits('');
    setMismatch(false);
  }

  return { stage, digits, mismatch, shakeKey, error, saving, onDigit, onBack, startOver };
}
