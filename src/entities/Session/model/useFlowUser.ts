'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { usePreview } from '@/src/shared/lib/usePreview';
import { clearSignedIn } from './sessionFlags';
import { useAuthUser } from './useAuthUser';

/** For the steps between sign in and the app (confirm email, PIN): they
 *  need a signed-in user, else back to sign in. */
export function useFlowUser() {
  const router = useRouter();
  const auth = useAuthUser();
  const preview = usePreview();
  const leaving = useRef(false);

  useEffect(() => {
    if (auth.status !== 'out' || preview !== false || leaving.current) return;
    // Without this, proxy.ts would still count them as signed in and send them to Home.
    clearSignedIn();
    router.replace('/sign-in');
  }, [auth.status, preview, router]);

  /** Call before signing out on purpose to go somewhere other than sign in. */
  const leave = useCallback(() => {
    leaving.current = true;
    clearSignedIn();
  }, []);

  return { leave, user: auth.user, ready: auth.status === 'in' || preview === true, preview: preview === true };
}
