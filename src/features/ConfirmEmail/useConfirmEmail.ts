'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { deleteUser, type User } from 'firebase/auth';
import { authErrorMessage, ensureUserDoc, sendConfirmEmail, signOut } from '@/src/entities/Session';
import { useCountdown } from '@/src/shared/lib/useCountdown';

const CHECK_EVERY_MS = 4000;

/** Waits for the link in the email to be opened (checked every few seconds
 *  and whenever the tab comes back), then moves on to the PIN. */
export function useConfirmEmail(user: User | null) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const wait = useCountdown(45);

  const check = useCallback(async () => {
    if (!user) return;
    await user.reload().catch(() => {});
    if (!user.emailVerified) return;
    await ensureUserDoc(user);
    router.replace('/create-pin');
  }, [user, router]);

  useEffect(() => {
    if (!user) return;
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    window.addEventListener('focus', check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
    };
  }, [user, check]);

  async function resend() {
    if (!user || sending || wait.left > 0) return;
    setSending(true);
    setError(null);
    try {
      await sendConfirmEmail(user);
      wait.start();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setSending(false);
    }
  }

  /** "Wrong email? Change it": the account was only just made and holds
   *  nothing yet, so it is removed and sign up starts again. */
  async function changeEmail() {
    if (!user) return;
    const email = user.email ?? '';
    try {
      await deleteUser(user);
    } catch {
      await signOut();
    }
    router.replace(`/sign-up?email=${encodeURIComponent(email)}`);
  }

  return { error, sending, wait: wait.left, resend, changeEmail };
}
