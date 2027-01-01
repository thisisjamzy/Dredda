'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { browserSessionPersistence, indexedDBLocalPersistence, setPersistence, signInWithEmailAndPassword } from 'firebase/auth';
import { getFirebaseAuth } from '@/src/core/shared/config/firebaseClient';
import { afterPassword, authErrorMessage, UNKNOWN_ERROR } from '@/src/entities/Session';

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
      // The store getAuth() looks in first. Any other is moved there when a second tab opens, which signed the first tab out.
      await setPersistence(auth, remember ? indexedDBLocalPersistence : browserSessionPersistence);
      const { user } = await signInWithEmailAndPassword(auth, email.trim(), password);
      router.replace(await afterPassword(user));
    } catch (err) {
      const message = authErrorMessage(err);
      // Only a failure Dredda has no words for is logged, so it can be read
      // in the browser console; a wrong password is not an error to log.
      if (message === UNKNOWN_ERROR) console.error('Sign in failed:', err);
      setError(message);
      setSubmitting(false);
    }
  }

  return { email, setEmail, password, setPassword, remember, setRemember, error, submitting, submit };
}
