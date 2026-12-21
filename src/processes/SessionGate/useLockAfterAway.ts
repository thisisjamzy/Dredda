'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { awaySince, clearAway, clearUnlocked, lockDue, lockMinutes, markAway, rememberReturn } from '@/src/entities/Session';

/** While the app is open and unlocked: note when it goes to the background,
 *  and on coming back after the chosen time, lock it and ask for the PIN.
 *  The PIN then returns to the page that was open. */
export function useLockAfterAway(uid: string | null) {
  const router = useRouter();

  useEffect(() => {
    if (!uid) return;
    const check = () => {
      if (document.visibilityState === 'hidden') {
        markAway(Date.now());
        return;
      }
      const due = lockDue(awaySince(), Date.now(), lockMinutes(uid));
      clearAway();
      if (!due) return;
      clearUnlocked();
      rememberReturn(window.location.pathname + window.location.search);
      router.replace('/unlock?away=1');
    };
    // A tab reopened after time away, with this tab's memory still there.
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [uid, router]);
}
