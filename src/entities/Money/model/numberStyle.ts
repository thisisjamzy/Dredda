'use client';

// "Numbers look like" (Settings, Preferences): kept on this device, like
// Hide amounts, and read before anything is drawn.

import { setNumberStyle, type NumberStyle } from './format';

const KEY = 'dredda.numberStyle';

export const NUMBER_STYLES: { value: NumberStyle; label: string }[] = [
  { value: 'space', label: '1 000 000' },
  { value: 'comma', label: '1,000,000' },
  { value: 'dot', label: '1.000.000' },
];

export function readNumberStyle(): NumberStyle {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'comma' || v === 'dot' ? v : 'space';
  } catch {
    return 'space';
  }
}

/** Saves the choice and reloads, so every amount on screen follows it. */
export function chooseNumberStyle(style: NumberStyle): void {
  try {
    localStorage.setItem(KEY, style);
  } catch {
    // Private mode: it lasts until the page closes.
  }
  setNumberStyle(style);
}

if (typeof window !== 'undefined') setNumberStyle(readNumberStyle());
