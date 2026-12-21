'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { browserLocalPersistence, browserSessionPersistence, setPersistence, signInWithEmailAndPassword } from 'firebase/auth';
import { getFirebaseAuth } from '@/src/core/shared/config/firebaseClient';
import { afterPassword, authErrorMessage } from '@/src/entities/Session';

/** Sign in with email and password. "Remember me" keeps the session after
 *  the browser closes; without it the session ends with the browser. */
export function useSignIn(initialEmail = '') {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const auth = getFirebaseAuth();
      await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
      const { user } = await signInWithEmailAndPassword(auth, email.trim(), password);
      router.replace(await afterPassword(user));
    } catch (err) {
      // Logged so a failure on the live site can be read in the browser console.
      console.error('Sign in failed:', err);
      setError(authErrorMessage(err));
      setSubmitting(false);
    }
  }

  return { email, setEmail, password, setPassword, remember, setRemember, error, submitting, submit };
}
