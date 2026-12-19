'use client';

import { signOut as firebaseSignOut } from 'firebase/auth';
import { getFirebaseAuth } from '@/src/core/shared/config/firebaseClient';
import { clearSignedIn } from './sessionFlags';

export async function signOut(): Promise<void> {
  clearSignedIn();
  await firebaseSignOut(getFirebaseAuth()).catch(() => {});
}
