'use client';

import { signOut as firebaseSignOut } from 'firebase/auth';
import { getFirebaseAuth } from '@/src/core/shared/config/firebaseClient';
import { forgetSearches } from './recentSearches';
import { clearSignedIn } from './sessionFlags';

export async function signOut(): Promise<void> {
  clearSignedIn();
  forgetSearches();
  await firebaseSignOut(getFirebaseAuth()).catch(() => {});
}
