'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { deleteUser, type User } from 'firebase/auth';
import { authErrorMessage, confirmWay, EMAIL_CODES_ON, hasAvatar, DEAD_CODE, ensureUserDoc, isCode, requestEmailCode, RESEND_AFTER_S, sendConfirmLink, sendErrorMessage, signOut, WRONG_CODE, type ConfirmWay } from '@/src/entities/Session';
import { useCountdown } from '@/src/shared/lib/useCountdown';

const CHECK_EVERY_MS = 4000;

/** Which way this server confirms emails: a code, or the link. */
function useWay(preview: boolean): ConfirmWay | null {
  const [way, setWay] = useState<ConfirmWay | null>(null);
  useEffect(() => {
    if (preview || !EMAIL_CODES_ON) return;
    let live = true;
    fetch('/api/email-code/status', { cache: 'no-store' })
      .then((r) => r.json() as Promise<{ codes?: boolean }>)
      .then((b) => live && setWay(b.codes ? 'code' : 'link'))
      .catch(() => live && setWay('link'));
    return () => {
      live = false;
    };
  }, [preview]);
  // Codes off: always the link. Else the preview shows the code page whatever this server can do.
  if (!EMAIL_CODES_ON) return 'link';
  return preview ? 'code' : way;
}

/** Confirming the email (build brief A1): a 5-digit code where the server
 *  can email one, else the link, checked every few seconds and whenever
 *  the tab comes back. Either way it moves on once the email is confirmed. */
export function useConfirmEmail(user: User | null, preview = false, leave: () => void = () => {}) {
  const router = useRouter();
  const way = useWay(preview);
  const [error, setError] = useState<string | null>(null);
  const [notSent, setNotSent] = useState(false);
  const [dead, setDead] = useState(false);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [code, setCode] = useState('');
  const wait = useCountdown(RESEND_AFTER_S);

  // A code or link sent moments ago (by Create account) still counts down.
  const startWait = wait.start;
  useEffect(() => {
    const known = user ? confirmWay(user.uid) : null;
    if (known?.problem) {
      // Kept by Create account or sign in, read once the user is known.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setNotSent(true);
      setError(known.problem);
    }
    if (preview || (known && Date.now() - known.sentAt < RESEND_AFTER_S * 1000)) startWait();
    // When the page opens (and once the user or the preview is known).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, user?.uid]);

  const moving = useRef(false);
  const moveOn = useCallback(async () => {
    if (!user || moving.current) return;
    moving.current = true;
    try {
      await ensureUserDoc(user);
      router.replace((await hasAvatar(user.uid).catch(() => true)) ? '/create-pin' : '/pick-avatar');
    } catch (err) {
      moving.current = false;
      setError(authErrorMessage(err));
    }
  }, [user, router]);

  const check = useCallback(async () => {
    if (!user) return;
    await user.reload().catch(() => {});
    if (user.emailVerified) await moveOn();
  }, [user, moveOn]);

  useEffect(() => {
    if (!user || way !== 'link') return;
    // Straight away too: the link in the email may have led here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void check();
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    window.addEventListener('focus', check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
    };
  }, [user, way, check]);

  async function submit(typed: string) {
    if (!isCode(typed) || checking || dead) return;
    if (preview) {
      setError(typed === '48217' ? null : WRONG_CODE);
      return;
    }
    if (!user) return;
    setChecking(true);
    setError(null);
    try {
      const res = await fetch('/api/email-code/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: typed }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; dead?: boolean; verified?: boolean };
      if (res.ok && body.verified) {
        await user.reload();
        await user.getIdToken(true);
        await moveOn();
        return;
      }
      if (body.dead) {
        setDead(true);
        setCode('');
        setError(DEAD_CODE);
      } else setError(body.error ?? WRONG_CODE);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setChecking(false);
    }
  }

  function type(next: string) {
    setCode(next);
    if (error && !dead) setError(null);
    if (isCode(next)) void submit(next);
  }

  async function resend() {
    if (!user || sending || wait.left > 0) return;
    setSending(true);
    setError(null);
    try {
      if (way === 'code') {
        const asked = await requestEmailCode(user);
        if (asked.way === 'link') await sendConfirmLink(user);
        else if ('error' in asked) throw new Error(asked.error);
        setDead(false);
        setCode('');
      } else await sendConfirmLink(user);
      setNotSent(false);
    } catch (err) {
      setError(sendErrorMessage(err));
    } finally {
      // After a refusal as well: asking again at once only makes Firebase wait longer.
      wait.start();
      setSending(false);
    }
  }

  /** "Wrong email? Change it": the account was only just made and holds
   *  nothing yet, so it is removed and sign up starts again. */
  async function changeEmail() {
    if (!user) return;
    const email = user.email ?? '';
    leave();
    try {
      await deleteUser(user);
    } catch {
      await signOut();
    }
    router.replace(`/sign-up?email=${encodeURIComponent(email)}`);
  }

  return { way, notSent, code, type, dead, checking, error, sending, wait: wait.left, resend, changeEmail };
}
