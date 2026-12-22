'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { applyActionCode, confirmPasswordReset, verifyPasswordResetCode, type Auth } from 'firebase/auth';
import { getFirebaseAuth } from '@/src/core/shared/config/firebaseClient';
import { authErrorMessage, MIN_PASSWORD } from '@/src/entities/Session';

type Stage = 'checking' | 'choose' | 'done' | 'emailConfirmed' | 'broken';

/** A code works once, so opening the same link twice (React runs effects
 *  twice in development) shares one answer. */
const confirming = new Map<string, Promise<void>>();
function confirmOnce(auth: Auth, code: string): Promise<void> {
  const asked = confirming.get(code) ?? applyActionCode(auth, code);
  confirming.set(code, asked);
  return asked;
}

/** Opens the links in Firebase's emails (?mode=...&oobCode=...): choose a
 *  new password, or confirm an email address. */
export function useResetPassword(mode: string | null, code: string | null) {
  const [stage, setStage] = useState<Stage>('checking');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const auth = getFirebaseAuth();
    let live = true;
    const settle = (s: Stage, e: string | null = null) => {
      if (!live) return;
      setStage(s);
      setError(e);
    };
    if (!code) settle('broken', 'This link is not complete. Ask for a new one.');
    else if (mode === 'verifyEmail') confirmOnce(auth, code).then(() => settle('emailConfirmed'), (err) => settle('broken', authErrorMessage(err)));
    else verifyPasswordResetCode(auth, code).then(() => settle('choose'), (err) => settle('broken', authErrorMessage(err)));
    return () => {
      live = false;
    };
  }, [mode, code]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!code || submitting) return;
    if (password.length < MIN_PASSWORD) {
      setError('Use 8 characters or more.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await confirmPasswordReset(getFirebaseAuth(), code, password);
      setStage('done');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return { stage, password, setPassword, error, submitting, save };
}
