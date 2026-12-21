'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { isUnlocked, useFlowUser } from '@/src/entities/Session';

/** The first start and the check-in come after the PIN: a locked session goes to unlock first. */
export function useStartUser() {
  const router = useRouter();
  const flow = useFlowUser();
  const locked = Boolean(flow.user && !flow.preview && !isUnlocked(flow.user.uid));
  useEffect(() => {
    if (locked) router.replace('/unlock');
  }, [locked, router]);
  return flow;
}
