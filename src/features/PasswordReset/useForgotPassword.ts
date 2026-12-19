'use client';

import { useState, type FormEvent } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { getFirebaseAuth } from '@/src/core/shared/config/firebaseClient';
import { authErrorMessage } from '@/src/entities/Session';
import { useCountdown } from '@/src/shared/lib/useCountdown';

/** Ported from Dreda's forgotPassword logic: send the link, then "Check
 *  your email" with a resend that waits 45 seconds. */
export function useForgotPassword(initialEmail = '') {
  const [email, setEmail] = useState(initialEmail);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const wait = useCountdown(45);

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (submitting || wait.left > 0) return;
    if (!email.trim()) {
      setError('Enter the email you sign in with.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await sendPasswordResetEmail(getFirebaseAuth(), email.trim());
      setSent(true);
      wait.start();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return { email, setEmail, sent, error, submitting, wait: wait.left, send };
}
