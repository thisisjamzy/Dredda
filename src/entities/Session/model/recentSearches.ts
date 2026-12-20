'use client';

import { useSyncExternalStore } from 'react';

// What was last opened from Search. Kept on this device only, and wiped on
// sign out: the names can say a lot about someone's money.

const KEY = 'dredda.recentSearches';
const EVENT = 'dredda:recent-searches';
const MOST = 4;

const read = () => {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
};

const write = (names: string[]) => {
  try {
    if (names.length) localStorage.setItem(KEY, names.join('\n'));
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode: nothing is remembered.
  }
  window.dispatchEvent(new Event(EVENT));
};

const split = (text: string) => text.split('\n').filter(Boolean);

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

export const useRecentSearches = () => split(useSyncExternalStore(subscribe, read, () => ''));
export const rememberSearch = (name: string) => write([name, ...split(read()).filter((n) => n !== name)].slice(0, MOST));
export const forgetSearches = () => write([]);
