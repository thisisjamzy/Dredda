'use client';

import { useSyncExternalStore } from 'react';
import { breakpoints } from '@/src/shared/config/breakpoints';

const QUERY = `(max-width: ${breakpoints.tablet - 1}px)`;

function subscribe(onChange: () => void) {
  const list = window.matchMedia(QUERY);
  list.addEventListener('change', onChange);
  return () => list.removeEventListener('change', onChange);
}

/** True below the tablet breakpoint. For behaviour only (how a panel
 *  moves, long press to choose); layout stays in CSS media queries. */
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
