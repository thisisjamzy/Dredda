'use client';

import { useSyncExternalStore } from 'react';

// "Hide amounts" (the eye on Home's balance). Kept on this device and
// shared by every amount on screen at once.

const KEY = 'dredda.hideAmounts';
const EVENT = 'dredda:hide-amounts';

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function useHiddenAmounts(): [boolean, (hidden: boolean) => void] {
  const hidden = useSyncExternalStore(subscribe, read, () => false);
  const set = (next: boolean) => {
    try {
      localStorage.setItem(KEY, next ? '1' : '0');
    } catch {
      // Private mode: the eye still works until the page closes.
    }
    window.dispatchEvent(new Event(EVENT));
  };
  return [hidden, set];
}
