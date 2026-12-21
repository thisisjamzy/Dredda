'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { addPinTry, checkPin, clearUnlocked, MAX_PIN_TRIES, PIN_LENGTH, resetPinTries, setPin, triesLeft } from '@/src/entities/Session';

export type ChangeStage = 'current' | 'new' | 'confirm' | 'done';

/** Change the PIN from Settings: the current PIN first, then the new one
 *  twice. A wrong current PIN counts as a wrong try, so five lead to Too
 *  many tries, as on the Enter PIN screen. In preview nothing is saved. */
export function useChangePin(uid: string | null, preview: boolean) {
  const router = useRouter();
  const [stage, setStage] = useState<ChangeStage>('current');
  const [current, setCurrent] = useState('');
  const [first, setFirst] = useState('');
  const [digits, setDigits] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [busy, setBusy] = useState(false);

  const wrong = (message: string) => {
    setNotice(message);
    setShakeKey((k) => k + 1);
    setDigits('');
  };

  const finish = useCallback(
    async (entered: string) => {
      if (stage === 'current') {
        if (!preview) {
          if (!uid) return;
          setBusy(true);
          const ok = await checkPin(uid, entered).catch(() => false);
          setBusy(false);
          if (!ok) {
            const tries = addPinTry(uid);
            if (tries >= MAX_PIN_TRIES) {
              clearUnlocked();
              router.replace('/locked');
              return;
            }
            const left = triesLeft(tries);
            return wrong(`That PIN is not right. You have ${left} ${left === 1 ? 'try' : 'tries'} left.`);
          }
          resetPinTries(uid);
        }
        setCurrent(entered);
        setNotice(null);
        setDigits('');
        setStage('new');
        return;
      }
      if (stage === 'new') {
        if (entered === current) return wrong('That is your PIN now. Pick a different one.');
        setFirst(entered);
        setNotice(null);
        setDigits('');
        setStage('confirm');
        return;
      }
      if (entered !== first) return wrong('Those two PINs do not match. Try again.');
      if (!preview) {
        if (!uid) return;
        setBusy(true);
        try {
          await setPin(uid, entered);
        } catch {
          setBusy(false);
          return wrong('Your new PIN could not be saved. Check your connection and try again.');
        }
        setBusy(false);
      }
      setNotice(null);
      setDigits('');
      setStage('done');
    },
    [stage, current, first, uid, preview, router],
  );

  const onDigit = useCallback(
    (d: string) => {
      if (busy || stage === 'done') return;
      setDigits((cur) => {
        if (cur.length >= PIN_LENGTH) return cur;
        const next = cur + d;
        if (next.length === PIN_LENGTH) window.setTimeout(() => void finish(next), 120);
        return next;
      });
    },
    [finish, busy, stage],
  );

  const onBack = useCallback(() => setDigits((cur) => cur.slice(0, -1)), []);

  const startOver = () => {
    setStage('new');
    setFirst('');
    setDigits('');
    setNotice(null);
  };

  return { stage, digits, notice, shakeKey, busy, onDigit, onBack, startOver };
}
