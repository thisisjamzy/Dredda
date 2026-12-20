'use client';

import { useSyncExternalStore } from 'react';
import { breakpoints } from '@/src/shared/config/breakpoints';

// The web navigation: the full drawer, or only its icons. The choice is
// kept on this device. Under 1280 the full drawer would squeeze the page, so
// there it is always the icons, and the drawer slides over the page instead.

const KEY = 'dredda.navClosed';
const EVENT = 'dredda:nav';
const ROOM = `(min-width: ${breakpoints.desktop}px)`;

function subscribe(onChange: () => void) {
  const room = window.matchMedia(ROOM);
  room.addEventListener('change', onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    room.removeEventListener('change', onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

/** For this visit, when the browser keeps nothing (private mode). */
let closedNow = false;

function closed(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return closedNow;
  }
}

const read = () => (window.matchMedia(ROOM).matches ? (closed() ? 'icons' : 'full') : 'over');

/** full: the drawer beside the page. icons: the rail, by choice. over: the rail, and the drawer slides over. */
export function useNavOpen(): ['full' | 'icons' | 'over', (open: boolean) => void] {
  const state = useSyncExternalStore(subscribe, read, () => 'full' as const);
  const set = (open: boolean) => {
    closedNow = !open;
    try {
      localStorage.setItem(KEY, open ? '0' : '1');
    } catch {
      // Private mode: closedNow keeps it until the page closes.
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return [state, set];
}
