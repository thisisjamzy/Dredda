'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthUser } from './useAuthUser';

/** For the steps between sign in and the app (confirm email, PIN): they
 *  need a signed-in user, else back to sign in. In development, ?preview
 *  shows the screen without one, to check its layout. */
export function useFlowUser() {
  const router = useRouter();
  const auth = useAuthUser();
  const [preview, setPreview] = useState<boolean | null>(null);

  useEffect(() => {
    // The address is only known in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreview(process.env.NODE_ENV === 'development' && new URLSearchParams(window.location.search).has('preview'));
  }, []);

  useEffect(() => {
    if (auth.status === 'out' && preview === false) router.replace('/sign-in');
  }, [auth.status, preview, router]);

  return { user: auth.user, ready: auth.status === 'in' || preview === true, preview: preview === true };
}
