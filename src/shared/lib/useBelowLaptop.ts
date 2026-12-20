'use client';

import { useSyncExternalStore } from 'react';
import { breakpoints } from '@/src/shared/config/breakpoints';

const QUERY = `(max-width: ${breakpoints.laptop - 1}px)`;

function subscribe(onChange: () => void) {
  const list = window.matchMedia(QUERY);
  list.addEventListener('change', onChange);
  return () => list.removeEventListener('change', onChange);
}

/** True on phones and tablets (below 1024). For behaviour only, such as
 *  typing an amount on the number pad instead of the keyboard. */
export function useBelowLaptop(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
