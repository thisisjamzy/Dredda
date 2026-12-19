'use client';

import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { getFirebaseAuth } from '@/src/core/shared/config/firebaseClient';

export type AuthState = { status: 'loading'; user: null } | { status: 'out'; user: null } | { status: 'in'; user: User };

/** The signed-in Firebase user, once Firebase has read its saved session. */
export function useAuthUser(): AuthState {
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null });
  useEffect(
    () => onAuthStateChanged(getFirebaseAuth(), (user) => setState(user ? { status: 'in', user } : { status: 'out', user: null })),
    [],
  );
  return state;
}
