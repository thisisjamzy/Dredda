'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { getFirebaseAuth } from '@/src/core/shared/config/firebaseClient';
import { authErrorMessage, markSignedIn, MIN_PASSWORD, startConfirming } from '@/src/entities/Session';


/** Create the account, then ask for the email to be confirmed. users/{uid}
 *  is written only once the email is confirmed, so an account made with a
 *  wrong email leaves nothing behind when it is changed. */
export function useSignUp(initialEmail = '') {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    if (password.length < MIN_PASSWORD) {
      setPasswordError('Use 8 characters or more.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setPasswordError(null);
    try {
      const { user } = await createUserWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
      // The account exists now, so a name that does not save must not look
      // like a failed sign up: it is tried twice, and can be set in Profile.
      const saveName = () => updateProfile(user, { displayName: name.trim() });
      await saveName().catch(saveName).catch((err) => console.warn('The name was not saved:', err));
      markSignedIn();
      router.replace(await startConfirming(user));
    } catch (err) {
      setError(authErrorMessage(err));
      setSubmitting(false);
    }
  }

  return { name, setName, email, setEmail, password, setPassword, error, passwordError, submitting, submit };
}
