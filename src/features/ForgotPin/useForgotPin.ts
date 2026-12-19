'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { EmailAuthProvider, reauthenticateWithCredential, type User } from 'firebase/auth';
import { authErrorMessage, markUnlocked } from '@/src/entities/Session';

/** "Forgot your PIN?": the password proves it is you, then a new PIN. */
export function useForgotPin(user: User | null) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!user?.email || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
      markUnlocked(user.uid);
      router.replace('/create-pin?new=1');
    } catch (err) {
      setError(authErrorMessage(err));
      setSubmitting(false);
    }
  }

  return { password, setPassword, error, submitting, submit };
}
